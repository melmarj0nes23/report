import type { Env, LguScope, TicketStatus } from '../types';
import { RequestError, jsonResponse, readBoundedJson } from '../security';

export async function handleLguWorklist(request: Request, env: Env, scope: LguScope): Promise<Response> {
  const url = new URL(request.url);
  const status = url.searchParams.get('status')?.trim();
  const category = url.searchParams.get('category')?.trim();
  const barangayId = url.searchParams.get('barangayId')?.trim();
  const lguFilter = url.searchParams.get('lguId')?.trim();
  const sla = url.searchParams.get('sla')?.trim(); // 'overdue' | 'due_soon' | 'on_track'
  const search = url.searchParams.get('q')?.trim();

  const where: string[] = [];
  const params: unknown[] = [];

  if (scope.role === 'superadmin') {
    if (lguFilter && lguFilter !== 'all') {
      where.push('t.lgu_id = ?');
      params.push(lguFilter);
    }
  } else {
    where.push('t.lgu_id = ?');
    params.push(scope.lguId);
    // Officers and dept_heads are scoped to their department; mayors see city-wide
    if (scope.departmentId && scope.role !== 'mayor') {
      where.push('t.department_id = ?');
      params.push(scope.departmentId);
    }
  }

  if (status && status !== 'all') {
    where.push('t.status = ?');
    params.push(status);
  }
  if (category && category !== 'all') {
    where.push('t.category = ?');
    params.push(category);
  }
  if (barangayId && barangayId !== 'all') {
    where.push('t.barangay_id = ?');
    params.push(barangayId);
  }
  if (sla === 'overdue') {
    where.push("t.status != 'resolved' AND datetime(t.sla_due_at) < datetime('now')");
  } else if (sla === 'due_soon') {
    where.push("t.status != 'resolved' AND datetime(t.sla_due_at) >= datetime('now') AND datetime(t.sla_due_at) <= datetime('now', '+24 hours')");
  } else if (sla === 'on_track') {
    where.push("t.status != 'resolved' AND datetime(t.sla_due_at) > datetime('now', '+24 hours')");
  }
  if (search) {
    where.push('(UPPER(t.ticket_code) LIKE ? OR LOWER(t.description) LIKE ? OR LOWER(b.name) LIKE ?)');
    const like = `%${search.toUpperCase()}%`;
    const likeLower = `%${search.toLowerCase()}%`;
    params.push(like, likeLower, likeLower);
  }

  const sql = `
    SELECT t.id, t.ticket_code, t.lgu_id, l.name AS lgu_name, t.barangay_id, b.name AS barangay_name,
           t.department_id, d.name AS department_name, d.code AS department_code,
           t.category, t.description, t.lat, t.lng, t.address_hint, t.status,
           t.assigned_officer_id, o.name AS assigned_officer_name,
           t.created_at, t.assigned_at, t.resolved_at, t.sla_due_at,
           (SELECT COUNT(*) FROM ticket_media tm WHERE tm.ticket_id = t.id AND tm.role = 'citizen_evidence') AS evidence_count
    FROM tickets t
    JOIN lgus l ON l.id = t.lgu_id
    JOIN barangays b ON b.id = t.barangay_id
    JOIN departments d ON d.id = t.department_id
    LEFT JOIN lgu_officers o ON o.id = t.assigned_officer_id
    WHERE ${where.length ? where.join(' AND ') : '1=1'}
    ORDER BY
      CASE t.status WHEN 'submitted' THEN 1 WHEN 'assigned' THEN 2 WHEN 'in_progress' THEN 3 ELSE 4 END,
      t.created_at DESC
    LIMIT 100
  `;

  const [ticketsRes, officersRes] = await Promise.all([
    env.DB.prepare(sql).bind(...params).all(),
    scope.role === 'superadmin'
      ? env.DB.prepare('SELECT id, name, department_id, role FROM lgu_officers ORDER BY lgu_id, name').all()
      : env.DB.prepare('SELECT id, name, department_id, role FROM lgu_officers WHERE lgu_id = ? ORDER BY name')
          .bind(scope.lguId)
          .all(),
  ]);

  return jsonResponse({
    scope,
    tickets: ticketsRes.results,
    officers: officersRes.results,
  });
}

function scopeWhere(scope: LguScope, alias = 't'): { clause: string; args: unknown[] } {
  if (scope.role === 'superadmin') return { clause: '', args: [] };
  if (scope.departmentId && scope.role !== 'mayor') {
    return { clause: `AND ${alias}.lgu_id = ? AND ${alias}.department_id = ?`, args: [scope.lguId, scope.departmentId] };
  }
  return { clause: `AND ${alias}.lgu_id = ?`, args: [scope.lguId] };
}

export async function handleLguTicketDetail(env: Env, scope: LguScope, ticketId: string): Promise<Response> {
  const { clause, args } = scopeWhere(scope, 't');

  const ticket = await env.DB.prepare(
    `SELECT t.*, l.name AS lgu_name, b.name AS barangay_name, d.name AS department_name,
            o.name AS assigned_officer_name
     FROM tickets t
     JOIN lgus l ON l.id = t.lgu_id
     JOIN barangays b ON b.id = t.barangay_id
     JOIN departments d ON d.id = t.department_id
     LEFT JOIN lgu_officers o ON o.id = t.assigned_officer_id
     WHERE t.id = ? ${clause}`
  )
    .bind(ticketId, ...args)
    .first();

  if (!ticket) throw new RequestError('Ticket not found in your LGU/department scope.', 404);

  const [media, events] = await Promise.all([
    env.DB.prepare('SELECT * FROM ticket_media WHERE ticket_id = ? ORDER BY created_at ASC').bind(ticketId).all(),
    env.DB.prepare('SELECT * FROM ticket_events WHERE ticket_id = ? ORDER BY created_at ASC').bind(ticketId).all(),
  ]);

  return jsonResponse({ ticket, media: media.results, events: events.results });
}

export async function handleLguUpdateTicket(
  request: Request,
  env: Env,
  scope: LguScope,
  ticketId: string
): Promise<Response> {
  const { clause, args } = scopeWhere(scope, 'tickets');

  const existing = await env.DB.prepare(
    `SELECT id, lgu_id, status, assigned_officer_id FROM tickets WHERE id = ? ${clause}`
  )
    .bind(ticketId, ...args)
    .first<{ id: string; lgu_id: string; status: TicketStatus; assigned_officer_id: string | null }>();

  if (!existing) throw new RequestError('Ticket not found in your LGU/department scope.', 404);

  const body = await readBoundedJson<{
    status?: TicketStatus;
    assignedOfficerId?: string | null;
    departmentId?: string;
    remark?: string;
  }>(request);

  const updates: string[] = [];
  const params: unknown[] = [];

  if (body.assignedOfficerId !== undefined) {
    updates.push('assigned_officer_id = ?');
    params.push(body.assignedOfficerId || null);
    if (body.assignedOfficerId && existing.status === 'submitted' && !body.status) {
      updates.push("status = 'assigned'", "assigned_at = COALESCE(assigned_at, datetime('now'))");
    }
  }

  if (body.departmentId) {
    updates.push('department_id = ?');
    params.push(body.departmentId);
  }

  if (body.status && ['submitted', 'assigned', 'in_progress', 'resolved'].includes(body.status)) {
    updates.push('status = ?');
    params.push(body.status);
    if (body.status === 'assigned') {
      updates.push("assigned_at = COALESCE(assigned_at, datetime('now'))");
    }
    if (body.status === 'resolved') {
      updates.push("resolved_at = COALESCE(resolved_at, datetime('now'))");
    }
  }

  if (updates.length > 0) {
    params.push(ticketId);
    await env.DB.prepare(`UPDATE tickets SET ${updates.join(', ')} WHERE id = ?`).bind(...params).run();
  }

  if (body.assignedOfficerId && body.assignedOfficerId !== existing.assigned_officer_id) {
    const officer = await env.DB.prepare('SELECT name FROM lgu_officers WHERE id = ?')
      .bind(body.assignedOfficerId)
      .first<{ name: string }>();
    await env.DB.prepare(
      `INSERT INTO ticket_events (id, ticket_id, actor_type, actor_name, event_type, note)
       VALUES (?, ?, 'officer', ?, 'assigned', ?)`
    )
      .bind(crypto.randomUUID(), ticketId, scope.name, `Assigned to ${officer?.name || 'team member'}`)
      .run();
  }

  if (body.status && body.status !== existing.status) {
    await env.DB.prepare(
      `INSERT INTO ticket_events (id, ticket_id, actor_type, actor_name, event_type, note)
       VALUES (?, ?, 'officer', ?, 'status_changed', ?)`
    )
      .bind(crypto.randomUUID(), ticketId, scope.name, `Status updated to ${body.status.replace('_', ' ')}`)
      .run();
  }

  if (body.remark?.trim()) {
    await env.DB.prepare(
      `INSERT INTO ticket_events (id, ticket_id, actor_type, actor_name, event_type, note)
       VALUES (?, ?, 'officer', ?, 'remark', ?)`
    )
      .bind(crypto.randomUUID(), ticketId, scope.name, body.remark.trim().slice(0, 500))
      .run();
  }

  return handleLguTicketDetail(env, scope, ticketId);
}

export async function handleLguResolveTicket(
  request: Request,
  env: Env,
  scope: LguScope,
  ticketId: string
): Promise<Response> {
  const { clause, args } = scopeWhere(scope, 'tickets');

  const existing = await env.DB.prepare(`SELECT id FROM tickets WHERE id = ? ${clause}`)
    .bind(ticketId, ...args)
    .first<{ id: string }>();
  if (!existing) throw new RequestError('Ticket not found in your LGU/department scope.', 404);

  const body = await readBoundedJson<{
    resolutionNote?: string;
    proofMedia?: {
      r2Key: string;
      publicUrl: string;
      mimeType: string;
      sizeBytes: number;
    };
  }>(request);

  if (!body.resolutionNote?.trim()) {
    throw new RequestError('Please provide a resolution summary note.', 400);
  }
  if (!body.proofMedia?.r2Key || !body.proofMedia?.publicUrl) {
    throw new RequestError('A proof-of-repair photo is required to close the ticket.', 400);
  }

  await env.DB.prepare(
    `UPDATE tickets SET status = 'resolved', resolved_at = datetime('now') WHERE id = ?`
  )
    .bind(ticketId)
    .run();

  await env.DB.prepare(
    `INSERT INTO ticket_media (id, ticket_id, role, media_type, r2_key, public_url, mime_type, size_bytes)
     VALUES (?, ?, 'resolution_proof', 'image', ?, ?, ?, ?)`
  )
    .bind(
      crypto.randomUUID(),
      ticketId,
      body.proofMedia.r2Key,
      body.proofMedia.publicUrl,
      body.proofMedia.mimeType,
      body.proofMedia.sizeBytes
    )
    .run();

  await env.DB.prepare(
    `INSERT INTO ticket_events (id, ticket_id, actor_type, actor_name, event_type, note)
     VALUES (?, ?, 'officer', ?, 'resolved', ?)`
  )
    .bind(crypto.randomUUID(), ticketId, scope.name, body.resolutionNote.trim().slice(0, 500))
    .run();

  return handleLguTicketDetail(env, scope, ticketId);
}

export async function handleLguOverview(env: Env, scope: LguScope): Promise<Response> {
  const { clause, args } = scopeWhere(scope, 't');

  const [summary, byCategory, byBarangay, retentionStats] = await Promise.all([
    env.DB.prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN t.status != 'resolved' THEN 1 ELSE 0 END) AS open_count,
         SUM(CASE WHEN t.status = 'resolved' THEN 1 ELSE 0 END) AS resolved_count,
         SUM(CASE WHEN t.status != 'resolved' AND datetime(t.sla_due_at) < datetime('now') THEN 1 ELSE 0 END) AS overdue_count,
         ROUND(AVG(CASE WHEN t.resolved_at IS NOT NULL THEN (julianday(t.resolved_at) - julianday(t.created_at)) * 24.0 END), 1) AS avg_resolution_hours
       FROM tickets t
       WHERE 1=1 ${clause}`
    )
      .bind(...args)
      .first(),
    env.DB.prepare(
      `SELECT t.category, COUNT(*) AS count,
              SUM(CASE WHEN t.status != 'resolved' THEN 1 ELSE 0 END) AS open_count
       FROM tickets t
       WHERE 1=1 ${clause}
       GROUP BY t.category ORDER BY count DESC`
    )
      .bind(...args)
      .all(),
    env.DB.prepare(
      `SELECT b.id AS barangay_id, b.name AS barangay_name, b.district,
              COUNT(*) AS count,
              SUM(CASE WHEN t.status != 'resolved' THEN 1 ELSE 0 END) AS open_count
       FROM tickets t
       JOIN barangays b ON b.id = t.barangay_id
       WHERE 1=1 ${clause}
       GROUP BY b.id ORDER BY count DESC LIMIT 8`
    )
      .bind(...args)
      .all(),
    env.DB.prepare(
      `SELECT
         COUNT(CASE WHEN tm.media_type = 'video' AND tm.purged_at IS NULL THEN 1 END) AS active_videos,
         COUNT(CASE WHEN tm.media_type = 'video' AND tm.purged_at IS NOT NULL THEN 1 END) AS purged_videos,
         COALESCE(SUM(CASE WHEN tm.purged_at IS NULL THEN tm.size_bytes ELSE 0 END), 0) AS active_storage_bytes
       FROM ticket_media tm
       JOIN tickets t ON t.id = tm.ticket_id
       WHERE 1=1 ${clause}`
    )
      .bind(...args)
      .first(),
  ]);

  return jsonResponse({
    scope,
    summary,
    byCategory: byCategory.results,
    byBarangay: byBarangay.results,
    storage: retentionStats,
  });
}
