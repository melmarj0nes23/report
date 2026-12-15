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

async function fetchClerkProfile(
  userId: string,
  env: Env
): Promise<{ email: string; name: string; role?: string; lguId?: string; departmentId?: string } | null> {
  if (!env.CLERK_SECRET_KEY) return null;
  try {
    const res = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${env.CLERK_SECRET_KEY}`, 'User-Agent': 'report-civictech-ph' },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const user = (await res.json()) as {
      first_name?: string;
      last_name?: string;
      primary_email_address_id?: string;
      public_metadata?: { role?: string; lgu_id?: string; department_id?: string };
      email_addresses?: Array<{ id: string; email_address: string; verification?: { status?: string } }>;
    };
    const verified = (user.email_addresses || []).filter((e) => e.verification?.status === 'verified');
    const primary = verified.find((e) => e.id === user.primary_email_address_id) || verified[0] || user.email_addresses?.[0];
    return {
      email: (primary?.email_address || '').trim().toLowerCase(),
      name: [user.first_name, user.last_name].filter(Boolean).join(' ').trim(),
      role: user.public_metadata?.role?.toLowerCase(),
      lguId: user.public_metadata?.lgu_id,
      departmentId: user.public_metadata?.department_id,
    };
  } catch {
    return null;
  }
}

export function isAdminRole(role: string): boolean {
  return role === 'superadmin' || role === 'admin' || role === 'mayor';
}

export async function requireLguScope(request: Request, env: Env): Promise<LguScope> {
  const authHeader = request.headers.get('Authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearer) {
    throw new RequestError('Authentication required. Please sign in to access the LGU Worklist.', 401);
  }

  const issuer = (env.CLERK_ISSUER || '').trim().replace(/\/+$/, '');
  if (!issuer || !issuer.startsWith('https://')) {
    throw new RequestError('Server auth misconfigured: CLERK_ISSUER is missing.', 503);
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
  const rawMetaRole = (meta?.role || '').toLowerCase();
  if (rawMetaRole === 'admin' || rawMetaRole === 'superadmin') {
    return {
      userId: claims.sub,
      officerId: null,
      name: claims.email || 'Admin',
      email: (claims.email || '').toLowerCase(),
      lguId: meta?.lgu_id || 'qc',
      departmentId: meta?.department_id ?? null,
      role: 'superadmin',
    };
  }
  if (meta?.lgu_id && meta?.role) {
    return {
      userId: claims.sub,
      officerId: null,
      name: claims.email || 'LGU Officer',
      email: (claims.email || '').toLowerCase(),
      lguId: meta.lgu_id,
      departmentId: meta.department_id ?? null,
      role: (meta.role as OfficerRole) || 'officer',
    };
  }

  // 2. Look up linked officer in D1 by clerk_user_id
  const officerByClerk = await env.DB.prepare(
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

  if (officerByClerk) {
    return {
      userId: claims.sub,
      officerId: officerByClerk.id,
      name: officerByClerk.name,
      email: officerByClerk.email,
      lguId: officerByClerk.lgu_id,
      departmentId: officerByClerk.department_id,
      role: officerByClerk.role,
    };
  }

  // 3. Resolve verified email via Clerk API and check lgu_officers or allowed_emails
  const profile = await fetchClerkProfile(claims.sub, env);
  const email = (profile?.email || claims.email || '').trim().toLowerCase();

  if (profile?.role === 'admin' || profile?.role === 'superadmin') {
    return {
      userId: claims.sub,
      officerId: null,
      name: profile.name || email || 'Admin',
      email,
      lguId: profile.lguId || 'qc',
      departmentId: profile.departmentId ?? null,
      role: 'superadmin',
    };
  }

  if (email) {
    const officerByEmail = await env.DB.prepare(
      'SELECT id, name, email, lgu_id, department_id, role FROM lgu_officers WHERE LOWER(email) = ?'
    )
      .bind(email)
      .first<{
        id: string;
        name: string;
        email: string;
        lgu_id: string;
        department_id: string | null;
        role: OfficerRole;
      }>();

    if (officerByEmail) {
      await env.DB.prepare('UPDATE lgu_officers SET clerk_user_id = ? WHERE id = ?')
        .bind(claims.sub, officerByEmail.id)
        .run();
      return {
        userId: claims.sub,
        officerId: officerByEmail.id,
        name: officerByEmail.name,
        email: officerByEmail.email,
        lguId: officerByEmail.lgu_id,
        departmentId: officerByEmail.department_id,
        role: officerByEmail.role,
      };
    }

    const allowed = await env.DB.prepare(
      'SELECT email, lgu_id, department_id, default_role FROM allowed_emails WHERE LOWER(email) = ?'
    )
      .bind(email)
      .first<{
        email: string;
        lgu_id: string;
        department_id: string | null;
        default_role: OfficerRole;
      }>();

    if (allowed) {
      const newId = `off-${crypto.randomUUID().slice(0, 8)}`;
      const displayName = profile?.name || email.split('@')[0];
      await env.DB.prepare(
        'INSERT INTO lgu_officers (id, clerk_user_id, email, name, lgu_id, department_id, role) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
        .bind(newId, claims.sub, email, displayName, allowed.lgu_id, allowed.department_id, allowed.default_role)
        .run();
      return {
        userId: claims.sub,
        officerId: newId,
        name: displayName,
        email,
        lguId: allowed.lgu_id,
        departmentId: allowed.department_id,
        role: allowed.default_role,
      };
    }
  }

  // 4. Dev fallback only when explicitly enabled
  if (env.ALLOW_PITCH_ROLE_SWITCH === 'true') {
    return {
      userId: claims.sub,
      officerId: 'off-qc-mayor',
      name: profile?.name || email || 'QC Mayor’s Action Center',
      email: email || 'mayor.office@quezoncity.gov.ph',
      lguId: 'qc',
      departmentId: null,
      role: 'mayor',
    };
  }

  throw new RequestError('Your email is not on the LGU allowlist. Contact an administrator.', 403);
}
