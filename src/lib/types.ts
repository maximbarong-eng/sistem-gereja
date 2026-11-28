export type Church = {
  id: string;
  name: string;
  slug: string;
  church_code: string;
  denomination?: string | null;
  registration_number?: string | null;
  founded_year?: number | null;
  pastor_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  vision?: string | null;
  mission?: string | null;
  logo_url?: string | null;
  stamp_url?: string | null;
  stamp_object_path?: string | null;
  bank_name?: string | null;
  bank_account_number?: string | null;
  bank_account_holder?: string | null;
  qris_image_url?: string | null;
  letter_number_format?: string | null;
  subscription_plan?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  city?: string | null;
  province?: string | null;
  postal_code?: string | null;
  member_count?: number | null;
  registered_by?: string | null;
  registered_at?: string | null;
  invite_code?: string | null;
  is_active: boolean;
};

export type ChurchUser = {
  id: string;
  church_id?: string;
  user_id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
};

export type Member = {
  id: string;
  church_id: string;
  full_name: string;
  member_number?: string | null;
  gender?: string | null;
  birth_date?: string | null;
  place_of_birth?: string | null;
  marital_status?: string | null;
  occupation?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  rayon?: string | null;
  sector?: string | null;
  cell_group?: string | null;
  baptism_status: string;
  membership_status: string;
  join_date?: string | null;
  baptism_date?: string | null;
  spouse_name?: string | null;
  father_name?: string | null;
  mother_name?: string | null;
  service_group?: string | null;
  notes?: string | null;
  family_id?: string | null;
  photo_url?: string | null;
  deleted_at?: string | null;
  created_at: string;
  updated_at?: string | null;
};

export type Schedule = {
  id: string;
  church_id: string;
  title: string;
  category: string;
  event_date: string;
  start_time?: string | null;
  end_time?: string | null;
  location?: string | null;
  speaker_or_leader?: string | null;
  notes?: string | null;
  is_published: boolean;
  created_at: string;
};

export type LetterRequest = {
  id: string;
  church_id: string;
  letter_type: string;
  applicant_name: string;
  letter_number?: string | null;
  purpose?: string | null;
  status: string;
  requested_date?: string | null;
  issued_date?: string | null;
  issued_by?: string | null;
  letter_details?: Record<string, unknown>;
  signature_name?: string | null;
  signature_path?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  qr_token?: string | null;
  issued_at?: string | null;
  deleted_at?: string | null;
  created_at: string;
};

export type Offering = {
  id: string;
  church_id: string;
  offering_date: string;
  category: string;
  amount: number;
  payment_method: string;
  donor_name?: string | null;
  donor_user_id?: string | null;
  proof_path?: string | null;
  private_note?: string | null;
  notes?: string | null;
  is_verified: boolean;
  verified_at?: string | null;
  created_at: string;
};

export type AuditLog = {
  id: string;
  church_id: string;
  actor_id?: string | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details?: Record<string, unknown> | null;
  created_at: string;
};

export type PublicChurchSchedule = {
  title: string;
  category: string;
  event_date: string;
  start_time?: string | null;
  end_time?: string | null;
  location?: string | null;
  speaker_or_leader?: string | null;
};

/** Warta published yang boleh dilihat publik (tanpa metadata internal). */
export type PublicChurchWarta = {
  title: string;
  issue_date: string;
  service_info?: string | null;
  offering_info?: string | null;
  schedule_info?: string | null;
  activities?: string | null;
  prayer_points?: string | null;
  announcements?: string | null;
  photo_url?: string | null;
  published_at?: string | null;
};

/** Hasil RPC get_public_church_page: hanya data yang boleh dilihat publik. */
export type Family = {
  id: string;
  church_id: string;
  family_name: string;
  family_card_number?: string | null;
  head_member_id?: string | null;
  head_of_family_name?: string | null;
  region_rayon?: string | null;
  address?: string | null;
  phone?: string | null;
  notes?: string | null;
  deleted_at?: string | null;
  created_at: string;
};

export type Asset = {
  id: string;
  church_id: string;
  asset_code: string;
  name: string;
  category?: string | null;
  photo_url?: string | null;
  purchase_date?: string | null;
  purchase_price?: number | null;
  quantity: number;
  condition_status: string;
  status: string;
  location?: string | null;
  responsible_person?: string | null;
  notes?: string | null;
  deleted_at?: string | null;
  created_at: string;
};

export type AssetMaintenance = {
  id: string;
  church_id: string;
  asset_id: string;
  maintenance_date: string;
  description: string;
  cost?: number | null;
  performed_by?: string | null;
  created_at: string;
};

export type Warta = {
  id: string;
  church_id: string;
  title: string;
  issue_date: string;
  service_info?: string | null;
  offering_info?: string | null;
  schedule_info?: string | null;
  activities?: string | null;
  prayer_points?: string | null;
  announcements?: string | null;
  photo_url?: string | null;
  status: 'draft' | 'published';
  published_at?: string | null;
  deleted_at?: string | null;
  created_at: string;
};

export type Announcement = {
  id: string;
  church_id: string;
  title: string;
  body: string;
  audience: string;
  is_published: boolean;
  published_at?: string | null;
  expires_at?: string | null;
  is_pinned?: boolean | null;
  deleted_at?: string | null;
  created_at: string;
};

export type ChatThread = {
  id: string;
  church_id: string;
  title: string;
  subject?: string | null;
  kind: string;
  thread_type?: string | null;
  is_active?: boolean | null;
  created_at: string;
};

export type ChatParticipant = {
  thread_id: string;
  user_id: string;
  role_in_thread: string;
  last_read_at?: string | null;
  is_muted?: boolean | null;
  is_blocked?: boolean | null;
};

export type ChatMessage = {
  id: string;
  church_id: string;
  thread_id: string;
  sender_id: string;
  body?: string | null;
  attachment_path?: string | null;
  attachment_name?: string | null;
  is_read?: boolean | null;
  created_at: string;
};

export type AppNotification = {
  id: string;
  church_id: string;
  user_id: string;
  title: string;
  body: string;
  link?: string | null;
  category: string;
  is_read: boolean;
  created_at: string;
};

export type SavedDraft = {
  id: string;
  church_id: string;
  user_id: string;
  draft_key: string;
  data: Record<string, unknown>;
  updated_at: string;
};

export type PlatformStats = {
  total_churches: number;
  active_churches: number;
  total_members: number;
  total_users: number;
  total_super_admins: number;
};

export type PublicChurchPage = {
  name: string;
  church_code: string;
  denomination?: string | null;
  founded_year?: number | null;
  pastor_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  province?: string | null;
  postal_code?: string | null;
  vision?: string | null;
  mission?: string | null;
  logo_url?: string | null;
  qris_image_url?: string | null;
  subscription_plan?: string | null;
  schedules: PublicChurchSchedule[];
  wartas: PublicChurchWarta[];
};
