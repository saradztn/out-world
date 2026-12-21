import type { RoomSnapshot } from "@/lib/watch/types";

export const BUFFERING_GRACE_PERIOD_MS = 25_000;

export function shouldEscalateBuffering(elapsedMs: number) {
  return elapsedMs >= BUFFERING_GRACE_PERIOD_MS;
}

/** Pure synchronization policy. UI/player effects stay outside this class. */
export class WatchSyncEngine {
  private version = -1;
  private readonly seen = new Set<string>();
  private applyingUntil = 0;

  constructor(private readonly driftThreshold = 1.35) {}

  get isApplyingRemoteState() {
    return Date.now() < this.applyingUntil;
  }

  markRemoteApply(milliseconds = 1_200) {
    this.applyingUntil = Date.now() + milliseconds;
  }

  accept(snapshot: RoomSnapshot, eventId?: string) {
    if (eventId) {
      if (this.seen.has(eventId)) return false;
      this.seen.add(eventId);
      if (this.seen.size > 128) this.seen.delete(this.seen.values().next().value as string);
    }
    const nextVersion = Number(snapshot.state_version ?? 0);
    if (nextVersion <= this.version) return false;
    this.version = nextVersion;
    return true;
  }

  getVersion() {
    return this.version;
  }

  sharedPosition(snapshot: RoomSnapshot, now = Date.now()) {
    const position = Math.max(0, Number(snapshot.current_position) || 0);
    if (snapshot.playback_state !== "playing") return position;
    const anchor = Date.parse(snapshot.resume_at ?? snapshot.state_updated_at);
    const startedAt = snapshot.resume_at ? Math.max(anchor, Date.now()) : anchor;
    const elapsed = Math.max(0, (now - startedAt) / 1000);
    return position + elapsed * (Number(snapshot.playback_rate) || 1);
  }

  needsSeek(localPosition: number, snapshot: RoomSnapshot, now = Date.now()) {
    return Math.abs(localPosition - this.sharedPosition(snapshot, now)) > this.driftThreshold;
  }
}
