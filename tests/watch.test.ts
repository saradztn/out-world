import { describe, expect, it } from "vitest";
import { extractYouTubeVideoId } from "@/lib/watch/youtube";
import { BUFFERING_GRACE_PERIOD_MS, WatchSyncEngine, shouldEscalateBuffering } from "@/lib/watch/watch-sync-engine";
import type { RoomSnapshot } from "@/lib/watch/types";

const snapshot = (overrides: Partial<RoomSnapshot> = {}): RoomSnapshot => ({
  id: "room", room_code: "72849163", host_user_id: "host", current_video_id: "dQw4w9WgXcQ", current_position: 12,
  playback_state: "paused", playback_rate: 1, state_version: 1, state_updated_at: new Date(1_000).toISOString(),
  resume_at: null, resume_after_buffering: false, host_controls_only: false, allow_guest_video_change: false,
  room_theme: "midnight", created_at: new Date(0).toISOString(), expires_at: new Date(10_000).toISOString(), ...overrides,
});

describe("YouTube URL validation", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?t=20", "dQw4w9WgXcQ"],
    ["https://youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
  ])("parses %s", (url, id) => expect(extractYouTubeVideoId(url)).toBe(id));
  it.each(["https://example.com/watch?v=dQw4w9WgXcQ", "javascript:alert(1)", "https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ", "https://youtu.be/not-valid"]) (
    "rejects %s", (url) => expect(extractYouTubeVideoId(url)).toBeNull(),
  );
});

describe("WatchSyncEngine", () => {
  it("allows transient buffering for 25 seconds before pausing both viewers", () => {
    expect(BUFFERING_GRACE_PERIOD_MS).toBe(25_000);
    expect(shouldEscalateBuffering(24_999)).toBe(false);
    expect(shouldEscalateBuffering(25_000)).toBe(true);
  });

  it("ignores duplicate IDs and stale room versions", () => {
    const engine = new WatchSyncEngine();
    expect(engine.accept(snapshot(), "event-1")).toBe(true);
    expect(engine.accept(snapshot({ state_version: 2 }), "event-1")).toBe(false);
    expect(engine.accept(snapshot({ state_version: 1 }), "event-2")).toBe(false);
    expect(engine.accept(snapshot({ state_version: 3 }), "event-3")).toBe(true);
  });
  it("estimates shared playback position and detects meaningful drift", () => {
    const engine = new WatchSyncEngine();
    const playing = snapshot({ playback_state: "playing", state_updated_at: new Date(1_000).toISOString(), current_position: 10 });
    expect(engine.sharedPosition(playing, 6_000)).toBeCloseTo(15);
    expect(engine.needsSeek(10, playing, 6_000)).toBe(true);
    expect(engine.needsSeek(14.2, playing, 6_000)).toBe(false);
  });
});
