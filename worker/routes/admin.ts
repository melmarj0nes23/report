import type { Env, LguScope, OfficerRole } from '../types';
import { isAdminRole } from '../auth';
import { RequestError, jsonResponse, readBoundedJson } from '../security';

const VALID_ROLES = new Set<string>(['officer', 'dept_head', 'mayor', 'superadmin']);

export function requireAdmin(scope: LguScope): void {
  if (!isAdminRole(scope.role)) {
    throw new RequestError('Admin access required.', 403);
  }
}

export async function handleLguMe(scope: LguScope): Promise<Response> {
  return jsonResponse({
    scope,
    isAdmin: isAdminRole(scope.role),
  });
}

export async function handleListAllowlist(env: Env, scope: LguScope): Promise<Response> {
  requireAdmin(scope);
  const { results } = await env.DB.prepare(
    `SELECT a.email, a.lgu_id, l.name AS lgu_name, a.department_id, d.name AS department_name,
            a.default_role, a.added_by, a.created_at
     FROM allowed_emails a
     LEFT JOIN lgus l ON l.id = a.lgu_id
     LEFT JOIN departments d ON d.id = a.department_id
     ORDER BY a.created_at DESC, a.email ASC`
  ).all();

  return jsonResponse({ users: results });
}

export async function handleAddAllowlist(request: Request, env: Env, scope: LguScope): Promise<Response> {
  requireAdmin(scope);
  const body = await readBoundedJson<{
    email?: string;
    lguId?: string;
    departmentId?: string | null;
    defaultRole?: OfficerRole;
  }>(request);

  const email = (body.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new RequestError('Please enter a valid email address.', 400);
  }

  const lguId = (body.lguId || '').trim();
  if (!lguId) throw new RequestError('Please select an LGU.', 400);

  const defaultRole = (body.defaultRole || 'officer').trim();
  if (!VALID_ROLES.has(defaultRole)) {
    throw new RequestError('Invalid role selected.', 400);
  }

  const departmentId = body.departmentId?.trim() || null;

  await env.DB.prepare(
    `INSERT INTO allowed_emails (email, lgu_id, department_id, default_role, added_by)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET
       lgu_id = excluded.lgu_id,
       department_id = excluded.department_id,
       default_role = excluded.default_role,
       added_by = excluded.added_by`
  )
    .bind(email, lguId, departmentId, defaultRole, scope.email || scope.name)
    .run();

  return handleListAllowlist(env, scope);
}

export async function handleDeleteAllowlist(env: Env, scope: LguScope, emailParam: string): Promise<Response> {
  requireAdmin(scope);
  const email = decodeURIComponent(emailParam).trim().toLowerCase();
  await env.DB.prepare('DELETE FROM allowed_emails WHERE LOWER(email) = ?').bind(email).run();
  return handleListAllowlist(env, scope);
}

export async function handleListRoles(env: Env, scope: LguScope): Promise<Response> {
  requireAdmin(scope);
  const { results } = await env.DB.prepare(
    `SELECT o.id, o.clerk_user_id, o.email, o.name, o.lgu_id, l.name AS lgu_name,
            o.department_id, d.name AS department_name, o.role, o.created_at
     FROM lgu_officers o
     LEFT JOIN lgus l ON l.id = o.lgu_id
     LEFT JOIN departments d ON d.id = o.department_id
     ORDER BY o.lgu_id ASC, o.name ASC`
  ).all();

  return jsonResponse({ officers: results });
}

export async function handleUpdateRole(
  request: Request,
  env: Env,
  scope: LguScope,
  officerId: string
): Promise<Response> {
  requireAdmin(scope);
  const body = await readBoundedJson<{
    lguId?: string;
    departmentId?: string | null;
    role?: OfficerRole;
  }>(request);

  const lguId = (body.lguId || '').trim();
  const role = (body.role || '').trim();
  const departmentId = body.departmentId?.trim() || null;

  if (!lguId) throw new RequestError('LGU is required.', 400);
  if (!VALID_ROLES.has(role)) throw new RequestError('Invalid role.', 400);

  const existing = await env.DB.prepare('SELECT id, clerk_user_id, email FROM lgu_officers WHERE id = ?')
    .bind(officerId)
    .first<{ id: string; clerk_user_id: string | null; email: string }>();

  if (!existing) throw new RequestError('User record not found.', 404);

  await env.DB.prepare('UPDATE lgu_officers SET lgu_id = ?, department_id = ?, role = ? WHERE id = ?')
    .bind(lguId, departmentId, role, officerId)
    .run();

  await env.DB.prepare(
    'UPDATE allowed_emails SET lgu_id = ?, department_id = ?, default_role = ? WHERE LOWER(email) = ?'
  )
    .bind(lguId, departmentId, role, existing.email.toLowerCase())
    .run();

  // Sync public_metadata to Clerk if linked and CLERK_SECRET_KEY is configured
  if (existing.clerk_user_id && env.CLERK_SECRET_KEY) {
    await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(existing.clerk_user_id)}/metadata`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${env.CLERK_SECRET_KEY}`,
        'Content-Type': 'application/json',
        'User-Agent': 'report-civictech-ph',
      },
      body: JSON.stringify({
        public_metadata: {
          lgu_id: lguId,
          department_id: departmentId,
          role,
        },
      }),
      signal: AbortSignal.timeout(8_000),
    }).catch(() => {});
  }

  return handleListRoles(env, scope);
}
