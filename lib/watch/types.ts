export type PlaybackState = "paused" | "playing" | "buffering" | "loading" | "ended";

export interface WatchRoom {
  id: string;
  room_code: string;
  host_user_id: string;
  current_video_id: string | null;
  current_position: number;
  playback_state: PlaybackState;
  playback_rate: number;
  state_version: number;
  state_updated_at: string;
  resume_at: string | null;
  resume_after_buffering: boolean;
  host_controls_only: boolean;
  allow_guest_video_change: boolean;
  room_theme: string;
  created_at: string;
  expires_at: string;
}

export interface WatchParticipant {
  user_id: string;
  display_name: string;
  role: "host" | "guest";
  is_ready: boolean;
  is_buffering: boolean;
  last_seen_at: string;
  joined_at: string;
}

export interface RoomSnapshot extends WatchRoom {
  participants?: WatchParticipant[];
}

export type WatchAction = "play" | "pause" | "seek" | "rate" | "buffering" | "ready" | "disconnect" | "video" | "ended" | "setting";

export interface WatchMessage {
  id: string;
  room_id: string;
  sender_id: string;
  display_name: string;
  content: string;
  created_at: string;
}
