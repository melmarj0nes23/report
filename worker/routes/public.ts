import type { Env, TicketCategory } from '../types';
import { RequestError, jsonResponse, readBoundedJson, signUploadToken, verifyTurnstile } from '../security';
import { validateImageUpload, validateVideoMeta } from '../media';

const CATEGORY_TO_DEPT_CODE: Record<TicketCategory, Record<string, string>> = {
  garbage: { qc: 'DPS', baguio: 'GSO' },
  illegal_dumping: { qc: 'DPS', baguio: 'GSO' },
  pothole: { qc: 'ENG', baguio: 'CEO' },
  streetlight: { qc: 'ENG', baguio: 'CEO' },
  drainage: { qc: 'ENG', baguio: 'CEO' },
  traffic_signage: { qc: 'TTMD', baguio: 'POSD' },
  sidewalk_hazard: { qc: 'ENG', baguio: 'CEO' },
  other: { qc: 'DPS', baguio: 'GSO' },
};

const VALID_CATEGORIES = new Set<string>(Object.keys(CATEGORY_TO_DEPT_CODE));

export async function handlePublicConfig(env: Env): Promise<Response> {
  const [lgus, barangays, departments, officers] = await Promise.all([
    env.DB.prepare('SELECT id, name, short_code, center_lat, center_lng, default_zoom, video_retention_days, sla_hours_default FROM lgus ORDER BY name').all(),
    env.DB.prepare('SELECT id, lgu_id, name, district, lat, lng FROM barangays ORDER BY lgu_id, name').all(),
    env.DB.prepare('SELECT id, lgu_id, code, name FROM departments ORDER BY lgu_id, name').all(),
    env.ALLOW_PITCH_ROLE_SWITCH === 'true'
      ? env.DB.prepare('SELECT id, name, email, lgu_id, department_id, role FROM lgu_officers ORDER BY lgu_id, role').all()
      : Promise.resolve({ results: [] }),
  ]);

  return jsonResponse({
    lgus: lgus.results,
    barangays: barangays.results,
    departments: departments.results,
    demoOfficers: officers.results,
    pitchMode: env.ALLOW_PITCH_ROLE_SWITCH === 'true',
  });
}

export async function handleCreateUploadToken(request: Request, env: Env, ip: string): Promise<Response> {
  const body = await readBoundedJson<{
    mediaType?: 'image' | 'video';
    mimeType?: string;
    sizeBytes?: number;
    durationSeconds?: number;
    turnstileToken?: string;
    purpose?: 'citizen' | 'proof';
  }>(request);

  if (body.purpose !== 'proof') {
    await verifyTurnstile(body.turnstileToken, ip, env);
  }

  const mediaType = body.mediaType;
  const mimeType = (body.mimeType || '').toLowerCase();
  const sizeBytes = Number(body.sizeBytes || 0);

  if (mediaType === 'image') {
    validateImageUpload(mimeType, sizeBytes);
  } else if (mediaType === 'video') {
    validateVideoMeta(mimeType, sizeBytes, body.durationSeconds);
  } else {
    throw new RequestError('Invalid mediaType. Must be image or video.', 400);
  }

  const ext =
    mimeType === 'image/webp'
      ? 'webp'
      : mimeType === 'image/png'
        ? 'png'
        : mimeType === 'image/jpeg'
          ? 'jpg'
          : mimeType === 'video/webm'
            ? 'webm'
            : mimeType === 'video/quicktime'
              ? 'mov'
              : 'mp4';

  const prefix = body.purpose === 'proof' ? 'proof' : 'evidence';
  const r2Key = `${prefix}/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
  const secret = env.UPLOAD_HMAC_SECRET || 'local-dev-upload-hmac-secret-change-in-prod';

  const uploadToken = await signUploadToken(
    {
      r2Key,
      mediaType,
      mimeType,
      maxBytes: mediaType === 'image' ? 250 * 1024 : 25 * 1024 * 1024,
      exp: Date.now() + 10 * 60 * 1000,
    },
    secret
  );

  return jsonResponse({
    uploadToken,
    uploadUrl: `/api/public/media/upload/${uploadToken}`,
    r2Key,
    publicUrl: `/media/${r2Key}`,
  });
}

export async function handleCreateTicket(request: Request, env: Env, ip: string): Promise<Response> {
  const body = await readBoundedJson<{
    lguId?: string;
    barangayId?: string;
    category?: string;
    description?: string;
    lat?: number;
    lng?: number;
    addressHint?: string;
    reporterContact?: string;
    turnstileToken?: string;
    media?: Array<{
      mediaType: 'image' | 'video';
      r2Key: string;
      publicUrl: string;
      mimeType: string;
      sizeBytes: number;
      durationSeconds?: number;
    }>;
  }>(request);

  await verifyTurnstile(body.turnstileToken, ip, env);

  const lguId = (body.lguId || '').trim();
  const barangayId = (body.barangayId || '').trim();
  const category = (body.category || '').trim() as TicketCategory;
  const description = (body.description || '').trim();
  const lat = Number(body.lat);
  const lng = Number(body.lng);

  if (!lguId || !barangayId) throw new RequestError('Please select an LGU and Barangay.', 400);
  if (!VALID_CATEGORIES.has(category)) throw new RequestError('Please select a valid issue category.', 400);
  if (description.length < 10 || description.length > 1000) {
    throw new RequestError('Description must be between 10 and 1000 characters.', 400);
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new RequestError('Valid GPS coordinates are required.', 400);
  }

  const lgu = await env.DB.prepare('SELECT id, short_code, sla_hours_default FROM lgus WHERE id = ?')
    .bind(lguId)
    .first<{ id: string; short_code: string; sla_hours_default: number }>();
  if (!lgu) throw new RequestError('Selected LGU was not found.', 404);

  const barangay = await env.DB.prepare('SELECT id FROM barangays WHERE id = ? AND lgu_id = ?')
    .bind(barangayId, lguId)
    .first<{ id: string }>();
  if (!barangay) throw new RequestError('Selected Barangay does not belong to this LGU.', 400);

  const deptCode = CATEGORY_TO_DEPT_CODE[category][lguId] || 'DPS';
  const dept = await env.DB.prepare('SELECT id FROM departments WHERE lgu_id = ? AND code = ?')
    .bind(lguId, deptCode)
    .first<{ id: string }>();
  const fallbackDept = dept
    ? dept
    : await env.DB.prepare('SELECT id FROM departments WHERE lgu_id = ? LIMIT 1')
        .bind(lguId)
        .first<{ id: string }>();
  if (!fallbackDept) throw new RequestError('No department configured for this LGU.', 500);

  const randomNum = Math.floor(1000 + Math.random() * 9000);
  const ticketCode = `${lgu.short_code}-${new Date().getFullYear()}-${randomNum}`;
  const ticketId = crypto.randomUUID();

  await env.DB.prepare(
    `INSERT INTO tickets (
      id, ticket_code, lgu_id, barangay_id, department_id, category, description,
      lat, lng, address_hint, status, reporter_contact, sla_due_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, datetime('now', '+' || ? || ' hours'))`
  )
    .bind(
      ticketId,
      ticketCode,
      lguId,
      barangayId,
      fallbackDept.id,
      category,
      description,
      lat,
      lng,
      body.addressHint?.trim().slice(0, 200) || null,
      body.reporterContact?.trim().slice(0, 120) || null,
      lgu.sla_hours_default
    )
    .run();

  if (Array.isArray(body.media)) {
    for (const item of body.media.slice(0, 4)) {
      if (!item.r2Key || !item.publicUrl) continue;
      await env.DB.prepare(
        `INSERT INTO ticket_media (id, ticket_id, role, media_type, r2_key, public_url, mime_type, size_bytes, duration_seconds)
         VALUES (?, ?, 'citizen_evidence', ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          crypto.randomUUID(),
          ticketId,
          item.mediaType,
          item.r2Key,
          item.publicUrl,
          item.mimeType,
          item.sizeBytes,
          item.durationSeconds ?? null
        )
        .run();
    }
  }

  await env.DB.prepare(
    `INSERT INTO ticket_events (id, ticket_id, actor_type, actor_name, event_type, note)
     VALUES (?, ?, 'citizen', 'Citizen Reporter', 'created', 'Report submitted via CivicTech Service')`
  )
    .bind(crypto.randomUUID(), ticketId)
    .run();

  return jsonResponse({ id: ticketId, ticketCode, status: 'submitted' }, 201);
}

export async function handleTrackTicket(env: Env, ticketCode: string): Promise<Response> {
  const code = ticketCode.trim().toUpperCase();
  const ticket = await env.DB.prepare(
    `SELECT t.id, t.ticket_code, t.lgu_id, l.name AS lgu_name, l.short_code,
            t.barangay_id, b.name AS barangay_name, t.department_id, d.name AS department_name,
            t.category, t.description, t.lat, t.lng, t.address_hint, t.status,
            o.name AS assigned_officer_name, t.created_at, t.assigned_at, t.resolved_at, t.sla_due_at
     FROM tickets t
     JOIN lgus l ON l.id = t.lgu_id
     JOIN barangays b ON b.id = t.barangay_id
     JOIN departments d ON d.id = t.department_id
     LEFT JOIN lgu_officers o ON o.id = t.assigned_officer_id
     WHERE UPPER(t.ticket_code) = ?`
  )
    .bind(code)
    .first();

  if (!ticket) {
    throw new RequestError(`Ticket "${code}" was not found.`, 404);
  }

  const [media, events] = await Promise.all([
    env.DB.prepare(
      `SELECT id, role, media_type, public_url, mime_type, size_bytes, duration_seconds, purged_at, created_at
       FROM ticket_media WHERE ticket_id = ? ORDER BY created_at ASC`
    )
      .bind((ticket as { id: string }).id)
      .all(),
    env.DB.prepare(
      `SELECT id, actor_type, actor_name, event_type, note, created_at
       FROM ticket_events WHERE ticket_id = ? ORDER BY created_at ASC`
    )
      .bind((ticket as { id: string }).id)
      .all(),
  ]);

  return jsonResponse({
    ticket,
    media: media.results,
    events: events.results,
  });
}
