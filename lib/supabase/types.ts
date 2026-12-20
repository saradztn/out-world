export interface DbProfile {
  id: string;
  user_id: string;
  birthday_day: number | null;
  birthday_month: number | null;
  birthday_year: number | null;
  location_label: string | null;
  profile_data: Record<string, unknown>;
  updated_at: string;
}

export interface DbMemory {
  id: string;
  owner_id: string;
  visibility: "private";
  category: string;
  title: string;
  content: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbSharedMemory {
  id: string;
  created_by: string;
  title: string;
  content: string;
  approved_by: string[];
  status: "pending" | "approved";
  created_at: string;
  updated_at: string;
}
