export type PersonaId = "raouf" | "asia" | `member:${string}`;
export type ThemeId =
  | "rose-dream"
  | "galaxy"
  | "midnight"
  | "sakura"
  | "dark-luxury"
  | "ocean"
  | "minimal-light"
  | "sunset"
  | "aurora";
export type ThemeMode = "light" | "dark";

export interface Member {
  user_id: string;
  persona_id: PersonaId;
  display_name: string;
  is_admin: boolean;
}

export interface Profile {
  user_id: string;
  birthday_day: number | null;
  birthday_month: number | null;
  birthday_year: number | null;
  location_label: string | null;
  profile_data: Record<string, unknown>;
  updated_at?: string;
}

export interface Conversation {
  id: string;
  owner_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_type: "user" | "assistant";
  content: string;
  is_partial: boolean;
  created_at: string;
}

export interface Memory {
  id: string;
  scope: "private" | "shared";
  owner_id?: string;
  created_by?: string;
  visibility?: "private";
  category: string;
  title: string;
  content: string;
  enabled?: boolean;
  status?: "pending" | "approved";
  approved_by?: string[];
  disabled_by?: string[];
  created_at: string;
  updated_at?: string;
}

export interface SavedLetter {
  id: string;
  owner_id: string;
  title: string;
  content: string;
  visibility: "private" | "shared";
  share_status: "private" | "pending" | "approved";
  consented_by: string[];
  created_at: string;
  updated_at: string;
}

export interface GalleryItem {
  id: string;
  owner_id: string;
  storage_path: string;
  album: string;
  description: string;
  created_at: string;
  signed_url: string;
}

export interface UserPreferences {
  theme: ThemeId;
  mode: ThemeMode;
  language: "ar" | "en";
  settings: {
    accent?: string;
    chatWallpaper?: "plain" | "mist" | "petal";
    reduceMotion?: boolean;
  };
}
