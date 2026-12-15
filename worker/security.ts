import type { Env } from './types';

export class RequestError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

export async function checkRateLimit(binding: RateLimit | undefined, key: string): Promise<void> {
  if (!binding) return;
  const { success } = await binding.limit({ key });
  if (!success) {
    throw new RequestError('Too many requests. Please wait a moment and try again.', 429);
  }
}

export async function readBoundedJson<T = Record<string, unknown>>(request: Request, maxBytes = 64 * 1024): Promise<T> {
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > maxBytes) throw new RequestError('Request payload is too large.', 413);
  const text = await request.text();
  if (text.length > maxBytes) throw new RequestError('Request payload is too large.', 413);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new RequestError('Invalid JSON payload.', 400);
  }
}

export async function verifyTurnstile(token: string | undefined, ip: string, env: Env): Promise<void> {
  const secret = (env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) {
    // Allow local dev when secret is unset, but reject in production if missing
    if ((env.SITE_URL || '').startsWith('https://') && !env.ALLOW_PITCH_ROLE_SWITCH) {
      throw new RequestError('Turnstile verification is not configured.', 503);
    }
    return;
  }
  if (!token || !token.trim()) {
    throw new RequestError('Please complete the anti-spam check.', 400);
  }
  // Cloudflare's documented test secret always passes for test tokens
  if (secret === '1x0000000000000000000000000000000AA' && token.startsWith('XXXX.DUMMY.TOKEN')) {
    return;
  }

  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', token.trim());
  if (ip && ip !== 'local') form.set('remoteip', ip);

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new RequestError('Anti-spam verification service unavailable.', 502);
  const data = (await res.json()) as { success?: boolean };
  if (!data.success) {
    throw new RequestError('Anti-spam check failed. Please refresh and try again.', 400);
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export interface UploadTokenPayload {
  r2Key: string;
  mediaType: 'image' | 'video';
  mimeType: string;
  maxBytes: number;
  exp: number;
}

export async function signUploadToken(payload: UploadTokenPayload, secret: string): Promise<string> {
  const data = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await getHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyUploadToken(token: string, secret: string): Promise<UploadTokenPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const key = await getHmacKey(secret);
  const ok = await crypto.subtle.verify('HMAC', key, fromBase64Url(sig), new TextEncoder().encode(data));
  if (!ok) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(data))) as UploadTokenPayload;
    if (!parsed.r2Key || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
