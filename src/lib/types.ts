export type TicketCategory =
  | 'garbage'
  | 'pothole'
  | 'streetlight'
  | 'drainage'
  | 'illegal_dumping'
  | 'traffic_signage'
  | 'sidewalk_hazard'
  | 'other';

export type TicketStatus = 'submitted' | 'assigned' | 'in_progress' | 'resolved';

export interface Lgu {
  id: string;
  name: string;
  short_code: string;
  center_lat: number;
  center_lng: number;
  default_zoom: number;
  video_retention_days: number;
  sla_hours_default: number;
}

export interface Barangay {
  id: string;
  lgu_id: string;
  name: string;
  district: string | null;
  lat: number;
  lng: number;
}

export interface Department {
  id: string;
  lgu_id: string;
  code: string;
  name: string;
}

export interface DemoOfficer {
  id: string;
  name: string;
  email: string;
  lgu_id: string;
  department_id: string | null;
  role: 'officer' | 'dept_head' | 'mayor' | 'superadmin';
}

export interface PublicConfig {
  lgus: Lgu[];
  barangays: Barangay[];
  departments: Department[];
  demoOfficers: DemoOfficer[];
  pitchMode: boolean;
}

export interface TicketMedia {
  id: string;
  role: 'citizen_evidence' | 'resolution_proof';
  media_type: 'image' | 'video';
  public_url: string;
  mime_type: string;
  size_bytes: number;
  duration_seconds: number | null;
  purged_at: string | null;
  created_at: string;
}

export interface TicketEvent {
  id: string;
  actor_type: 'citizen' | 'officer' | 'system';
  actor_name: string;
  event_type: 'created' | 'assigned' | 'status_changed' | 'remark' | 'resolved';
  note: string;
  created_at: string;
}

export interface TicketRecord {
  id: string;
  ticket_code: string;
  lgu_id: string;
  lgu_name: string;
  barangay_id: string;
  barangay_name: string;
  department_id: string;
  department_name: string;
  department_code?: string;
  category: TicketCategory;
  description: string;
  lat: number;
  lng: number;
  address_hint: string | null;
  status: TicketStatus;
  assigned_officer_id: string | null;
  assigned_officer_name: string | null;
  created_at: string;
  assigned_at: string | null;
  resolved_at: string | null;
  sla_due_at: string;
  evidence_count?: number;
}

export const CATEGORIES: Array<{ id: TicketCategory; label: string; hint: string }> = [
  { id: 'garbage', label: 'Uncollected Garbage', hint: 'Overflowing bins or missed collection' },
  { id: 'pothole', label: 'Pothole / Road Damage', hint: 'Road craters, cracks, or cave-ins' },
  { id: 'streetlight', label: 'Streetlight Outage', hint: 'Dark streets or flickering lamps' },
  { id: 'drainage', label: 'Clogged Drainage', hint: 'Blocked inlets, canals, or flooding' },
  { id: 'illegal_dumping', label: 'Illegal Dumping', hint: 'Dumped debris or waste piles' },
  { id: 'traffic_signage', label: 'Traffic / Signage', hint: 'Damaged signs or faded markings' },
  { id: 'sidewalk_hazard', label: 'Sidewalk / Manhole', hint: 'Broken walkways or open manholes' },
  { id: 'other', label: 'Other Civic Issue', hint: 'Trees, parks, or other hazards' },
];

export function categoryLabel(cat: string): string {
  return CATEGORIES.find((c) => c.id === cat)?.label ?? cat;
}

export function statusLabel(status: TicketStatus): string {
  switch (status) {
    case 'submitted':
      return 'Submitted';
    case 'assigned':
      return 'Assigned';
    case 'in_progress':
      return 'In Progress';
    case 'resolved':
      return 'Resolved';
  }
}

export function computeSlaState(ticket: { status: TicketStatus; sla_due_at: string }): {
  code: 'overdue' | 'due_soon' | 'on_track' | 'closed';
  label: string;
} {
  if (ticket.status === 'resolved') return { code: 'closed', label: 'Closed' };
  const dueMs = new Date(ticket.sla_due_at.replace(' ', 'T') + 'Z').getTime();
  const diffHours = (dueMs - Date.now()) / 3_600_000;
  if (diffHours < 0) return { code: 'overdue', label: `Overdue ${Math.abs(Math.round(diffHours))}h` };
  if (diffHours <= 24) return { code: 'due_soon', label: `${Math.ceil(diffHours)}h left` };
  return { code: 'on_track', label: `${Math.ceil(diffHours)}h left` };
}
