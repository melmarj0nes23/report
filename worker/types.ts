export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  UPLOADS?: R2Bucket;
  API_RATE_LIMITER?: RateLimit;
  FORM_RATE_LIMITER?: RateLimit;
  USER_RATE_LIMITER?: RateLimit;
  SITE_URL?: string;
  CLERK_ISSUER?: string;
  CLERK_SECRET_KEY?: string;
  CLERK_AUTHORIZED_PARTIES?: string;
  TURNSTILE_SECRET_KEY?: string;
  UPLOAD_HMAC_SECRET?: string;
  ALLOW_PITCH_ROLE_SWITCH?: string;
}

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

export type OfficerRole = 'officer' | 'dept_head' | 'mayor' | 'superadmin';

export interface LguScope {
  userId: string;
  officerId: string | null;
  name: string;
  email: string;
  lguId: string;
  departmentId: string | null;
  role: OfficerRole;
}
