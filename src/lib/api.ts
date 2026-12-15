import type { PublicConfig, TicketEvent, TicketMedia, TicketRecord, TicketStatus } from './types';

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchPublicConfig(): Promise<PublicConfig> {
  return parseJson(await fetch('/api/public/config'));
}

export async function uploadMediaFile(params: {
  blob: Blob;
  mediaType: 'image' | 'video';
  mimeType: string;
  durationSeconds?: number;
  turnstileToken?: string;
  purpose: 'citizen' | 'proof';
}): Promise<{ r2Key: string; publicUrl: string; sizeBytes: number }> {
  const tokenRes = await parseJson<{
    uploadUrl: string;
    r2Key: string;
    publicUrl: string;
  }>(
    await fetch('/api/public/upload-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mediaType: params.mediaType,
        mimeType: params.mimeType,
        sizeBytes: params.blob.size,
        durationSeconds: params.durationSeconds,
        turnstileToken: params.turnstileToken,
        purpose: params.purpose,
      }),
    })
  );

  const putRes = await fetch(tokenRes.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': params.mimeType },
    body: params.blob,
  });
  await parseJson(putRes);

  return {
    r2Key: tokenRes.r2Key,
    publicUrl: tokenRes.publicUrl,
    sizeBytes: params.blob.size,
  };
}

export async function submitTicket(payload: {
  lguId: string;
  barangayId: string;
  category: string;
  description: string;
  lat: number;
  lng: number;
  addressHint?: string;
  reporterContact?: string;
  turnstileToken: string;
  media: Array<{
    mediaType: 'image' | 'video';
    r2Key: string;
    publicUrl: string;
    mimeType: string;
    sizeBytes: number;
    durationSeconds?: number;
  }>;
}): Promise<{ id: string; ticketCode: string; status: TicketStatus }> {
  return parseJson(
    await fetch('/api/public/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  );
}

export async function trackTicket(ticketCode: string): Promise<{
  ticket: TicketRecord;
  media: TicketMedia[];
  events: TicketEvent[];
}> {
  return parseJson(await fetch(`/api/public/tickets/${encodeURIComponent(ticketCode)}`));
}

function lguHeaders(token: string, demoOfficerId?: string): HeadersInit {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (demoOfficerId) headers['X-Demo-Officer-Id'] = demoOfficerId;
  return headers;
}

export async function fetchLguWorklist(
  token: string,
  filters: Record<string, string>,
  demoOfficerId?: string
): Promise<{
  scope: { lguId: string; departmentId: string | null; role: string; name: string };
  tickets: TicketRecord[];
  officers: Array<{ id: string; name: string; department_id: string | null; role: string }>;
}> {
  const qs = new URLSearchParams(filters).toString();
  return parseJson(
    await fetch(`/api/lgu/worklist?${qs}`, {
      headers: lguHeaders(token, demoOfficerId),
    })
  );
}

export async function fetchLguTicketDetail(
  token: string,
  ticketId: string,
  demoOfficerId?: string
): Promise<{ ticket: TicketRecord; media: TicketMedia[]; events: TicketEvent[] }> {
  return parseJson(
    await fetch(`/api/lgu/tickets/${encodeURIComponent(ticketId)}`, {
      headers: lguHeaders(token, demoOfficerId),
    })
  );
}

export async function updateLguTicket(
  token: string,
  ticketId: string,
  patch: {
    status?: TicketStatus;
    assignedOfficerId?: string | null;
    remark?: string;
  },
  demoOfficerId?: string
): Promise<{ ticket: TicketRecord; media: TicketMedia[]; events: TicketEvent[] }> {
  return parseJson(
    await fetch(`/api/lgu/tickets/${encodeURIComponent(ticketId)}`, {
      method: 'PATCH',
      headers: { ...lguHeaders(token, demoOfficerId), 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
  );
}

export async function resolveLguTicket(
  token: string,
  ticketId: string,
  payload: {
    resolutionNote: string;
    proofMedia: { r2Key: string; publicUrl: string; mimeType: string; sizeBytes: number };
  },
  demoOfficerId?: string
): Promise<{ ticket: TicketRecord; media: TicketMedia[]; events: TicketEvent[] }> {
  return parseJson(
    await fetch(`/api/lgu/tickets/${encodeURIComponent(ticketId)}/resolve`, {
      method: 'POST',
      headers: { ...lguHeaders(token, demoOfficerId), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  );
}

export async function fetchLguOverview(
  token: string,
  demoOfficerId?: string
): Promise<{
  scope: { lguId: string; departmentId: string | null; role: string; name: string };
  summary: {
    total: number;
    open_count: number;
    resolved_count: number;
    overdue_count: number;
    avg_resolution_hours: number | null;
  };
  byCategory: Array<{ category: string; count: number; open_count: number }>;
  byBarangay: Array<{ barangay_id: string; barangay_name: string; district: string | null; count: number; open_count: number }>;
  storage: { active_videos: number; purged_videos: number; active_storage_bytes: number };
}> {
  return parseJson(
    await fetch('/api/lgu/overview', {
      headers: lguHeaders(token, demoOfficerId),
    })
  );
}

export async function fetchLguMe(
  token: string,
  demoOfficerId?: string
): Promise<{
  scope: { lguId: string; departmentId: string | null; role: string; name: string; email: string };
  isAdmin: boolean;
}> {
  return parseJson(
    await fetch('/api/lgu/me', {
      headers: lguHeaders(token, demoOfficerId),
    })
  );
}

export interface AllowlistUserRow {
  email: string;
  lgu_id: string;
  lgu_name: string | null;
  department_id: string | null;
  department_name: string | null;
  default_role: 'officer' | 'dept_head' | 'mayor' | 'superadmin';
  added_by: string | null;
  created_at: string;
}

export async function fetchAllowlistUsers(
  token: string,
  demoOfficerId?: string
): Promise<{ users: AllowlistUserRow[] }> {
  return parseJson(
    await fetch('/api/lgu/admin/users', {
      headers: lguHeaders(token, demoOfficerId),
    })
  );
}

export async function addAllowlistUser(
  token: string,
  payload: { email: string; lguId: string; departmentId: string | null; defaultRole: string },
  demoOfficerId?: string
): Promise<{ users: AllowlistUserRow[] }> {
  return parseJson(
    await fetch('/api/lgu/admin/users', {
      method: 'POST',
      headers: { ...lguHeaders(token, demoOfficerId), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  );
}

export async function deleteAllowlistUser(
  token: string,
  email: string,
  demoOfficerId?: string
): Promise<{ users: AllowlistUserRow[] }> {
  return parseJson(
    await fetch(`/api/lgu/admin/users/${encodeURIComponent(email)}`, {
      method: 'DELETE',
      headers: lguHeaders(token, demoOfficerId),
    })
  );
}

export interface OfficerRoleRow {
  id: string;
  clerk_user_id: string | null;
  email: string;
  name: string;
  lgu_id: string;
  lgu_name: string | null;
  department_id: string | null;
  department_name: string | null;
  role: 'officer' | 'dept_head' | 'mayor' | 'superadmin';
  created_at: string;
}

export async function fetchAdminRoles(
  token: string,
  demoOfficerId?: string
): Promise<{ officers: OfficerRoleRow[] }> {
  return parseJson(
    await fetch('/api/lgu/admin/roles', {
      headers: lguHeaders(token, demoOfficerId),
    })
  );
}

export async function updateAdminRole(
  token: string,
  officerId: string,
  payload: { lguId: string; departmentId: string | null; role: string },
  demoOfficerId?: string
): Promise<{ officers: OfficerRoleRow[] }> {
  return parseJson(
    await fetch(`/api/lgu/admin/roles/${encodeURIComponent(officerId)}`, {
      method: 'PATCH',
      headers: { ...lguHeaders(token, demoOfficerId), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  );
}
