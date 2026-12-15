import type { Env } from './types';
import { RequestError, verifyUploadToken } from './security';

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB (WebP client-compressed images are ~80-250 KB)
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB

const ALLOWED_IMAGE_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png']);
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

export function validateImageUpload(mimeType: string, sizeBytes: number): void {
  if (!ALLOWED_IMAGE_TYPES.has(mimeType)) {
    throw new RequestError('Unsupported image format. Please upload WebP, JPEG, or PNG.', 400);
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_IMAGE_BYTES) {
    throw new RequestError('Image must be under 2 MB after compression.', 400);
  }
}

export function validateVideoMeta(mimeType: string, sizeBytes: number, durationSeconds?: number): void {
  if (!ALLOWED_VIDEO_TYPES.has(mimeType)) {
    throw new RequestError('Unsupported video format. Use MP4, WebM, or MOV.', 400);
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_VIDEO_BYTES) {
    throw new RequestError('Video exceeds the 25 MB limit.', 400);
  }
  if (typeof durationSeconds === 'number' && durationSeconds > 15.5) {
    throw new RequestError('Video exceeds the 15-second duration limit.', 400);
  }
}

export async function handleDirectMediaUpload(request: Request, env: Env, token: string): Promise<Response> {
  const secret = env.UPLOAD_HMAC_SECRET || 'local-dev-upload-hmac-secret-change-in-prod';
  const payload = await verifyUploadToken(token, secret);
  if (!payload) {
    throw new RequestError('Upload token is invalid or expired.', 403);
  }

  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > payload.maxBytes) {
    throw new RequestError(`File exceeds maximum allowed size (${Math.round(payload.maxBytes / (1024 * 1024))} MB).`, 413);
  }
  if (!request.body) {
    throw new RequestError('Empty upload body.', 400);
  }

  if (env.UPLOADS) {
    await env.UPLOADS.put(payload.r2Key, request.body, {
      httpMetadata: { contentType: payload.mimeType },
    });
  } else {
    // D1 chunked fallback when R2 is not bound (test Cloudflare account without R2)
    const buf = await request.arrayBuffer();
    if (buf.byteLength > 10 * 1024 * 1024) {
      throw new RequestError('File exceeds 10 MB D1 fallback limit (R2 not configured).', 413);
    }
    const bytes = new Uint8Array(buf);
    const CHUNK = 512 * 1024;
    for (let offset = 0, idx = 0; offset < bytes.length; offset += CHUNK, idx++) {
      const slice = bytes.subarray(offset, Math.min(offset + CHUNK, bytes.length));
      await env.DB.prepare(
        'INSERT OR REPLACE INTO media_blobs (r2_key, chunk_index, mime_type, data) VALUES (?, ?, ?, ?)'
      )
        .bind(payload.r2Key, idx, payload.mimeType, slice)
        .run();
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      r2Key: payload.r2Key,
      publicUrl: `/media/${payload.r2Key}`,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }
  );
}

export async function handleMediaGet(request: Request, env: Env, key: string): Promise<Response> {
  if (!key || key.includes('..')) {
    return new Response('Not found', { status: 404 });
  }

  if (env.UPLOADS) {
    const rangeHeader = request.headers.get('Range');
    if (rangeHeader) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
      if (match) {
        const start = Number(match[1]);
        const headObj = await env.UPLOADS.head(key);
        if (!headObj) return new Response('Media not found', { status: 404 });

        const end = match[2] ? Math.min(Number(match[2]), headObj.size - 1) : headObj.size - 1;
        if (start > end || start >= headObj.size) {
          return new Response('Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${headObj.size}` },
          });
        }

        const obj = await env.UPLOADS.get(key, {
          range: { offset: start, length: end - start + 1 },
        });
        if (!obj) return new Response('Media not found', { status: 404 });

        const headers = new Headers();
        obj.writeHttpMetadata(headers);
        headers.set('Content-Range', `bytes ${start}-${end}/${headObj.size}`);
        headers.set('Content-Length', String(end - start + 1));
        headers.set('Accept-Ranges', 'bytes');
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        return new Response(obj.body, { status: 206, headers });
      }
    }

    const obj = await env.UPLOADS.get(key);
    if (obj) {
      const headers = new Headers();
      obj.writeHttpMetadata(headers);
      headers.set('Accept-Ranges', 'bytes');
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      return new Response(obj.body, { status: 200, headers });
    }
  }

  // D1 fallback lookup
  const { results } = await env.DB.prepare(
    'SELECT mime_type, data FROM media_blobs WHERE r2_key = ? ORDER BY chunk_index ASC'
  )
    .bind(key)
    .all<{ mime_type: string; data: ArrayBuffer | number[] }>();

  if (!results.length) return new Response('Media not found', { status: 404 });

  const chunks = results.map((r) => (r.data instanceof ArrayBuffer ? new Uint8Array(r.data) : new Uint8Array(r.data)));
  const totalLen = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const combined = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    combined.set(c, pos);
    pos += c.byteLength;
  }

  return new Response(combined, {
    status: 200,
    headers: {
      'Content-Type': results[0].mime_type,
      'Content-Length': String(totalLen),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}

/**
 * Daily retention cron: purges R2 video files whose ticket has been resolved
 * longer than the LGU's configured `video_retention_days` (default 14 days).
 */
export async function purgeExpiredVideos(env: Env): Promise<{ purgedCount: number }> {
  const { results } = await env.DB.prepare(
    `SELECT tm.id, tm.r2_key
     FROM ticket_media tm
     JOIN tickets t ON t.id = tm.ticket_id
     JOIN lgus l ON l.id = t.lgu_id
     WHERE tm.media_type = 'video'
       AND tm.purged_at IS NULL
       AND t.status = 'resolved'
       AND t.resolved_at IS NOT NULL
       AND datetime(t.resolved_at, '+' || l.video_retention_days || ' days') <= datetime('now')
     LIMIT 100`
  ).all<{ id: string; r2_key: string }>();

  let purgedCount = 0;
  for (const row of results) {
    try {
      if (env.UPLOADS) {
        await env.UPLOADS.delete(row.r2_key);
      }
      await env.DB.prepare('DELETE FROM media_blobs WHERE r2_key = ?').bind(row.r2_key).run();
      await env.DB.prepare("UPDATE ticket_media SET purged_at = datetime('now') WHERE id = ?")
        .bind(row.id)
        .run();
      purgedCount++;
    } catch (err) {
      console.error('Failed to purge expired video', row.r2_key, err);
    }
  }
  return { purgedCount };
}
