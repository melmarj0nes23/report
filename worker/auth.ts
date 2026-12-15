import type { Env, LguScope, OfficerRole } from './types';
import { RequestError } from './security';

interface JwkKey {
  kid?: string;
  kty: string;
  n?: string;
  e?: string;
  alg?: string;
}

interface JwtHeader {
  kid?: string;
  alg?: string;
}

interface JwtClaims {
  sub?: string;
  iss?: string;
  exp?: number;
  nbf?: number;
  azp?: string;
  email?: string;
  public_metadata?: {
    lgu_id?: string;
    department_id?: string;
    role?: string;
  };
}

let cachedJwks: { issuer: string; keys: JwkKey[]; fetchedAt: number } | null = null;

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function decodeJwtPart<T>(part: string): T {
  return JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(part))) as T;
}

async function getJwks(issuer: string, refresh = false): Promise<JwkKey[]> {
  const now = Date.now();
  if (cachedJwks && cachedJwks.issuer === issuer && now - cachedJwks.fetchedAt < (refresh ? 5_000 : 300_000)) {
    return cachedJwks.keys;
  }
  const res = await fetch(`${issuer}/.well-known/jwks.json`, {
    headers: { 'User-Agent': 'report-civictech-ph' },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error('Clerk signing keys are unavailable.');
  const data = (await res.json()) as { keys?: JwkKey[] };
  const keys = data.keys ?? [];
  cachedJwks = { issuer, keys, fetchedAt: now };
  return keys;
}

async function verifyClerkJwt(token: string, env: Env): Promise<JwtClaims | null> {
  const issuer = (env.CLERK_ISSUER || '').trim().replace(/\/+$/, '');
  if (!issuer || !issuer.startsWith('https://')) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header: JwtHeader;
  let claims: JwtClaims;
  try {
    header = decodeJwtPart<JwtHeader>(parts[0]);
    claims = decodeJwtPart<JwtClaims>(parts[1]);
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || !claims.sub || !claims.exp) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (claims.exp < nowSec - 30) return null;
  if (claims.nbf && claims.nbf > nowSec + 30) return null;
  if ((claims.iss || '').replace(/\/+$/, '') !== issuer) return null;

  let keys = await getJwks(issuer, false);
  let jwk = keys.find((k) => !header.kid || k.kid === header.kid);
  if (!jwk) {
    keys = await getJwks(issuer, true);
    jwk = keys.find((k) => !header.kid || k.kid === header.kid);
  }
  if (!jwk || !jwk.n || !jwk.e) return null;

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signedBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const sigBytes = base64UrlToUint8Array(parts[2]);
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, sigBytes, signedBytes);
  return valid ? claims : null;
}

export async function requireLguScope(request: Request, env: Env): Promise<LguScope> {
  const authHeader = request.headers.get('Authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearer) {
    throw new RequestError('Authentication required. Please sign in to access the LGU Worklist.', 401);
  }

  const claims = await verifyClerkJwt(bearer, env);
  if (!claims || !claims.sub) {
    throw new RequestError('Invalid or expired session token.', 401);
  }

  // Optional live-pitch officer switcher (when ALLOW_PITCH_ROLE_SWITCH === "true")
  const demoOfficerId = request.headers.get('X-Demo-Officer-Id')?.trim();
  if (demoOfficerId && env.ALLOW_PITCH_ROLE_SWITCH === 'true') {
    const demoRow = await env.DB.prepare(
      'SELECT id, name, email, lgu_id, department_id, role FROM lgu_officers WHERE id = ?'
    )
      .bind(demoOfficerId)
      .first<{
        id: string;
        name: string;
        email: string;
        lgu_id: string;
        department_id: string | null;
        role: OfficerRole;
      }>();

    if (demoRow) {
      return {
        userId: claims.sub,
        officerId: demoRow.id,
        name: demoRow.name,
        email: demoRow.email,
        lguId: demoRow.lgu_id,
        departmentId: demoRow.department_id,
        role: demoRow.role,
      };
    }
  }

  // 1. Check Clerk public_metadata if configured
  const meta = claims.public_metadata;
  if (meta?.lgu_id && meta?.role) {
    return {
      userId: claims.sub,
      officerId: null,
      name: claims.email || 'LGU Officer',
      email: claims.email || '',
      lguId: meta.lgu_id,
      departmentId: meta.department_id ?? null,
      role: (meta.role as OfficerRole) || 'officer',
    };
  }

  // 2. Fallback: look up linked officer in D1 by clerk_user_id
  const officerRow = await env.DB.prepare(
    'SELECT id, name, email, lgu_id, department_id, role FROM lgu_officers WHERE clerk_user_id = ?'
  )
    .bind(claims.sub)
    .first<{
      id: string;
      name: string;
      email: string;
      lgu_id: string;
      department_id: string | null;
      role: OfficerRole;
    }>();

  if (officerRow) {
    return {
      userId: claims.sub,
      officerId: officerRow.id,
      name: officerRow.name,
      email: officerRow.email,
      lguId: officerRow.lgu_id,
      departmentId: officerRow.department_id,
      role: officerRow.role,
    };
  }

  // 3. Pitch-mode default: if signed into Clerk in dev/demo without metadata yet, default to QC Mayor's Action Center
  if (env.ALLOW_PITCH_ROLE_SWITCH === 'true') {
    return {
      userId: claims.sub,
      officerId: 'off-qc-mayor',
      name: claims.email || 'QC Demo Officer',
      email: claims.email || 'demo@quezoncity.gov.ph',
      lguId: 'qc',
      departmentId: null,
      role: 'mayor',
    };
  }

  throw new RequestError('Your account is not assigned to an LGU or department yet.', 403);
}
