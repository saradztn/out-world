"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, Clapperboard, Copy, Expand, Link2, LoaderCircle, MapPin, MessageCircle, Pause, Play, Send, Settings2, ShieldCheck, SkipBack, SkipForward, Sparkles, Users, Volume2, VolumeX, X } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ensureGuestSession } from "@/lib/supabase/guest";
import { BUFFERING_GRACE_PERIOD_MS, WatchSyncEngine, shouldEscalateBuffering } from "@/lib/watch/watch-sync-engine";
import type { RoomSnapshot, WatchAction, WatchMessage, WatchParticipant } from "@/lib/watch/types";
import { extractYouTubeVideoId } from "@/lib/watch/youtube";

type PlayerStateEvent = { data: number };
type Player = {
  playVideo(): void; pauseVideo(): void; seekTo(seconds: number, allowSeekAhead: boolean): void; cueVideoById(videoId: string, startSeconds?: number): void;
  loadVideoById(videoId: string, startSeconds?: number): void; getCurrentTime(): number; getDuration(): number; getPlayerState(): number;
  setPlaybackRate(rate: number): void; getPlaybackRate(): number; setVolume(volume: number): void; getVolume(): number;
  mute(): void; unMute(): void; isMuted(): boolean; destroy(): void; getIframe(): HTMLIFrameElement;
};
type YTNamespace = { Player: new (element: HTMLElement, options: Record<string, unknown>) => Player; PlayerState: { ENDED: number; PLAYING: number; PAUSED: number; BUFFERING: number; CUED: number } };
declare global { interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void; } }

const THEMES = [
  { id: "midnight", name: "Midnight", color: "#101018" }, { id: "galaxy", name: "Galaxy", color: "#211840" }, { id: "rose", name: "Rose", color: "#351c2b" },
  { id: "neon", name: "Neon", color: "#182233" }, { id: "luxury", name: "Black Luxury", color: "#24221d" }, { id: "sunset", name: "Sunset", color: "#39251f" },
  { id: "rain", name: "Rainy Night", color: "#14212b" }, { id: "cozy", name: "Cozy", color: "#35271f" }, { id: "aurora", name: "Aurora", color: "#18282c" }, { id: "minimal", name: "Minimal", color: "#18191c" },
];
const EMOJIS = ["❤️", "😂", "😭", "😮", "🔥"];
const YT_SCRIPT = "https://www.youtube.com/iframe_api";
const brandName = process.env.NEXT_PUBLIC_APP_NAME?.trim() || "Love Asia";

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}` : `${minutes}:${String(secs).padStart(2, "0")}`;
}

export default function RoomClient() {
  const params = useParams<{ code: string }>();
  const code = params.code;
  const router = useRouter();
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<Player | null>(null);
  const channelRef = useRef<ReturnType<Awaited<ReturnType<typeof ensureGuestSession>>["supabase"]["channel"]> | null>(null);
  const supabaseRef = useRef<Awaited<ReturnType<typeof ensureGuestSession>>["supabase"] | null>(null);
  const engine = useRef(new WatchSyncEngine());
  const roomRef = useRef<RoomSnapshot | null>(null);
  const userIdRef = useRef("");
  const skipEventsUntil = useRef(0);
  const lastPlayerState = useRef(-1);
  const seekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bufferingTimer = useRef<number | null>(null);
  const playbackStartTimer = useRef<number | null>(null);
  const countdownTimer = useRef<number | null>(null);
  const partnerDisconnectTimer = useRef<number | null>(null);
  const participantHeartbeat = useRef<number | null>(null);
  const locationWatchId = useRef<number | null>(null);
  const seekingUntil = useRef(0);
  const localBuffering = useRef(false);
  const partnerOnline = useRef<boolean | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [userId, setUserId] = useState("");
  const [participants, setParticipants] = useState<WatchParticipant[]>([]);
  const [messages, setMessages] = useState<WatchMessage[]>([]);
  const [status, setStatus] = useState("جارٍ تجهيز الغرفة...");
  const [error, setError] = useState("");
  const [playerReady, setPlayerReady] = useState(false);
  const playerReadyRef = useRef(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [volume, setVolume] = useState(72);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [chatOpen, setChatOpen] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoError, setVideoError] = useState("");
  const [busyVideo, setBusyVideo] = useState(false);
  const [cinema, setCinema] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [localTheme, setLocalTheme] = useState("midnight");
  const [copied, setCopied] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const [toast, setToast] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [now, setNow] = useState(0);
  const [connection, setConnection] = useState("connecting");
  const [locationSharing, setLocationSharing] = useState(false);
  const [locationStatus, setLocationStatus] = useState("");
  const [reactions, setReactions] = useState<Array<{ id: string; emoji: string }>>([]);

  const currentParticipant = participants.find((person) => person.user_id === userId);
  const partner = participants.find((person) => person.user_id !== userId);
  const isHost = currentParticipant?.role === "host";
  const readyCount = participants.filter((person) => person.is_ready).length;
  const canStart = participants.length === 2 && readyCount === 2 && Boolean(room?.current_video_id) && room?.playback_state !== "playing";
  const shouldShowPause = room?.playback_state === "playing" || (room?.playback_state === "buffering" && room.resume_after_buffering);
  const controlsLocked = Boolean(room?.host_controls_only && !isHost);
  const theme = THEMES.find((item) => item.id === localTheme) ?? THEMES[0];
  const playbackTime = useMemo(() => {
    if (!room || room.playback_state !== "playing") return position;
    const anchor = Date.parse(room.resume_at ?? room.state_updated_at);
    return room.current_position + Math.max(0, now - anchor) / 1000 * (room.playback_rate || 1);
  }, [room, now, position]);

  const flashToast = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 2300);
  }, []);

  function clearBufferingTimer() {
    if (bufferingTimer.current !== null) window.clearTimeout(bufferingTimer.current);
    bufferingTimer.current = null;
  }

  function clearPlaybackTimers() {
    if (playbackStartTimer.current) clearTimeout(playbackStartTimer.current);
    if (countdownTimer.current) clearInterval(countdownTimer.current);
    playbackStartTimer.current = null;
    countdownTimer.current = null;
    setCountdown(0);
  }

  const applySnapshot = useCallback((snapshot: RoomSnapshot, eventId?: string, fromRemote = false, eventAction?: WatchAction) => {
    if (!engine.current.accept(snapshot, eventId)) return;
    const previousVideoId = roomRef.current?.current_video_id;
    roomRef.current = snapshot;
    setRoom(snapshot);
    if (fromRemote) skipEventsUntil.current = Date.now() + 1500;
    const player = playerRef.current;
    if (snapshot.playback_state !== "playing") {
      clearPlaybackTimers();
      clearBufferingTimer();
    }
    if (!player || !snapshot.current_video_id) return;
    const state = window.YT?.PlayerState;
    if (!state) return;
    engine.current.markRemoteApply(1600);
    if (snapshot.playback_state === "loading") {
      if (previousVideoId !== snapshot.current_video_id) player.cueVideoById(snapshot.current_video_id, 0);
      setStatus("جارٍ تحميل الفيديو.");
      return;
    }
    if (snapshot.playback_state === "buffering") {
      if (!localBuffering.current) player.pauseVideo();
      setStatus(eventAction === "disconnect" ? "انقطع اتصال الطرف الآخر؛ ننتظر عودته." : localBuffering.current ? "الفيديو متوقف حتى يعود اتصالك." : "يوجد تأخير في اتصال الطرف الآخر.");
      return;
    }
    if (snapshot.playback_state === "ended") {
      player.pauseVideo();
      player.seekTo(snapshot.current_position, true);
      setStatus("انتهى الفيديو.");
      return;
    }
    const targetPosition = engine.current.sharedPosition(snapshot);
    if (engine.current.needsSeek(player.getCurrentTime(), snapshot)) {
      seekingUntil.current = Date.now() + 1_200;
      player.seekTo(targetPosition, true);
    }
    if (player.getPlaybackRate() !== snapshot.playback_rate) player.setPlaybackRate(snapshot.playback_rate);
    setSpeed(snapshot.playback_rate);
    if (snapshot.playback_state === "playing") {
      const wait = snapshot.resume_at ? Math.max(0, Date.parse(snapshot.resume_at) - Date.now()) : 0;
      if (playbackStartTimer.current) clearTimeout(playbackStartTimer.current);
      if (countdownTimer.current) clearInterval(countdownTimer.current);
      if (wait > 100) {
        player.pauseVideo();
        const startsAt = Date.now() + wait;
        setCountdown(Math.ceil(wait / 1000));
        countdownTimer.current = window.setInterval(() => {
          const remaining = Math.max(0, Math.ceil((startsAt - Date.now()) / 1000));
          setCountdown(remaining);
          if (remaining === 0 && countdownTimer.current) clearInterval(countdownTimer.current);
        }, 150);
        setStatus("جاري بدء التشغيل...");
        playbackStartTimer.current = window.setTimeout(() => {
          playbackStartTimer.current = null;
          player.playVideo();
          setCountdown(0);
        }, wait);
      } else {
        setStatus("الفيديو يعمل.");
        if (player.getPlayerState() !== state.PLAYING) player.playVideo();
      }
      return;
    }
    setCountdown(0);
    player.pauseVideo();
    if (snapshot.playback_state === "paused") setStatus("موقوف مؤقتاً");
  }, []);

  const postAction = useCallback(async (action: WatchAction, details: { position?: number; rate?: number; videoId?: string } = {}) => {
    if (!roomRef.current) return null;
    if (action === "buffering") localBuffering.current = true;
    if (action === "ready") localBuffering.current = false;
    const eventId = crypto.randomUUID();
    try {
      const response = await fetch(`/api/rooms/${code}/control`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, action, ...details }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نزامنوا الأمر.");
      const snapshot = data.room as RoomSnapshot;
      applySnapshot(snapshot, eventId, false, action);
      const actorId = userIdRef.current;
      if (action === "ready") setParticipants((items) => items.map((person) => person.user_id === actorId ? { ...person, is_ready: true, is_buffering: false } : person));
      if (action === "buffering") setParticipants((items) => items.map((person) => person.user_id === actorId ? { ...person, is_ready: false, is_buffering: true } : person));
      if (action === "video") setParticipants((items) => items.map((person) => ({ ...person, is_ready: false, is_buffering: false })));
      const channel = channelRef.current;
      if (channel) await channel.send({ type: "broadcast", event: "room-state", payload: { room: snapshot, eventId, action, actorId } });
      return snapshot;
    } catch (caught) {
      if (action === "buffering" || action === "ready") localBuffering.current = false;
      const message = caught instanceof Error ? caught.message : "الاتصال بالغرفة تقطع.";
      setError(message);
      window.setTimeout(() => setError(""), 4500);
      return null;
    }
  }, [applySnapshot, code]);

  const scheduleBufferingEscalation = useCallback(() => {
    if (bufferingTimer.current !== null || roomRef.current?.playback_state !== "playing") return;
    const startedAt = Date.now();
    const escalateIfStillBuffering = () => {
      const elapsed = Date.now() - startedAt;
      if (!shouldEscalateBuffering(elapsed)) {
        bufferingTimer.current = window.setTimeout(escalateIfStillBuffering, BUFFERING_GRACE_PERIOD_MS - elapsed);
        return;
      }
      bufferingTimer.current = null;
      const player = playerRef.current;
      const active = roomRef.current;
      if (player && player.getPlayerState() === window.YT?.PlayerState.BUFFERING && active?.playback_state === "playing") {
        void postAction("buffering", { position: player.getCurrentTime() });
      }
    };
    bufferingTimer.current = window.setTimeout(escalateIfStillBuffering, BUFFERING_GRACE_PERIOD_MS);
  }, [postAction]);

  const refreshRoom = useCallback(async () => {
    const response = await fetch(`/api/rooms/${code}`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "الغرفة غير متاحة.");
    userIdRef.current = data.userId;
    setUserId(data.userId);
    setParticipants(data.participants ?? []);
    setMessages(data.messages ?? []);
    applySnapshot({ ...data.room, participants: data.participants } as RoomSnapshot);
    return data;
  }, [applySnapshot, code]);

  useEffect(() => {
    let alive = true;
    let activeChannel: ReturnType<Awaited<ReturnType<typeof ensureGuestSession>>["supabase"]["channel"]> | null = null;
    async function initialize() {
      try {
        const invitedName = new URLSearchParams(window.location.search).get("name");
        const safeInviteName = invitedName === "Asia" ? invitedName : null;
        const savedName = window.localStorage.getItem("together-display-name") || safeInviteName || "Asia";
        window.localStorage.setItem("together-display-name", savedName);
        const savedTheme = window.localStorage.getItem("together-theme");
        if (savedTheme && THEMES.some((item) => item.id === savedTheme)) setLocalTheme(savedTheme);
        const { supabase, user } = await ensureGuestSession();
        if (!alive) return;
        supabaseRef.current = supabase;
        userIdRef.current = user.id;
        setUserId(user.id);
        const joined = await fetch("/api/rooms/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, displayName: savedName }) });
        const joinData = await joined.json();
        if (!joined.ok) throw new Error(joinData.error ?? "الغرفة غير موجودة.");
        const data = await refreshRoom();
        if (!alive) return;
        participantHeartbeat.current = window.setInterval(() => {
          void fetch(`/api/rooms/${code}/heartbeat`, { method: "POST" });
        }, 30_000);
        setStatus(data.room.current_video_id ? "جارٍ تجهيز الفيديو..." : "أضف رابط فيديو للبدء.");
        const channel = supabase.channel(`watch:${data.room.id}`, { config: { private: true, presence: { key: user.id } } });
        activeChannel = channel;
        channelRef.current = channel;
        channel.on("broadcast", { event: "room-state" }, ({ payload }) => {
          if (!payload?.room) return;
          const actorId = String(payload.actorId ?? "");
          if (actorId === user.id && payload.action === "buffering") localBuffering.current = true;
          if (actorId === user.id && payload.action === "ready") localBuffering.current = false;
          if (actorId !== user.id && payload.action === "pause") flashToast("تم إيقاف الفيديو.");
          if (actorId !== user.id && payload.action === "play") flashToast("استؤنف التشغيل.");
          if (actorId !== user.id && payload.action === "video") flashToast("تم تغيير الفيديو.");
          if (actorId !== user.id && payload.action === "buffering") flashToast("يوجد تأخير في اتصال الطرف الآخر.");
          applySnapshot(payload.room as RoomSnapshot, payload.eventId as string, true, payload.action as WatchAction);
          if (payload.action === "ready") setParticipants((items) => items.map((person) => person.user_id === actorId ? { ...person, is_ready: true, is_buffering: false } : person));
          if (payload.action === "buffering") setParticipants((items) => items.map((person) => person.user_id === actorId ? { ...person, is_ready: false, is_buffering: true } : person));
          if (payload.action === "video") setParticipants((items) => items.map((person) => ({ ...person, is_ready: false, is_buffering: false })));
        });
        channel.on("broadcast", { event: "chat" }, ({ payload }) => {
          const message = payload?.message as WatchMessage | undefined;
          if (message && message.sender_id !== userIdRef.current) setMessages((items) => items.some((item) => item.id === message.id) ? items : [...items, message]);
        });
        channel.on("broadcast", { event: "reaction" }, ({ payload }) => {
          if (!payload?.emoji) return;
          const id = crypto.randomUUID();
          setReactions((items) => [...items, { id, emoji: String(payload.emoji) }].slice(-8));
          window.setTimeout(() => setReactions((items) => items.filter((item) => item.id !== id)), 2600);
        });
        channel.on("broadcast", { event: "chat-delete" }, ({ payload }) => {
          if (payload?.id) setMessages((items) => items.filter((message) => message.id !== payload.id));
        });
        channel.on("presence", { event: "sync" }, () => {
          const state = channel.presenceState<{ user_id: string; display_name: string; ready: boolean }>();
          const onlineIds = new Set(Object.values(state).flat().map((item) => item.user_id));
          setConnection("connected");
          setParticipants((list) => list.map((person) => ({ ...person, online: onlineIds.has(person.user_id) } as WatchParticipant)));
          const remote = [...onlineIds].some((id) => id !== user.id);
          const previousRemote = partnerOnline.current;
          if (previousRemote !== null && previousRemote !== remote) flashToast(remote ? "انضم الطرف الآخر إلى الغرفة." : "انقطع اتصال الطرف الآخر؛ ننتظر عودته.");
          partnerOnline.current = remote;
          if (remote && partnerDisconnectTimer.current) {
            window.clearTimeout(partnerDisconnectTimer.current);
            partnerDisconnectTimer.current = null;
          } else if (!remote && previousRemote !== false && roomRef.current?.playback_state === "playing") {
            partnerDisconnectTimer.current = window.setTimeout(() => {
              partnerDisconnectTimer.current = null;
              const player = playerRef.current;
              if (partnerOnline.current === false && roomRef.current?.playback_state === "playing") {
                void postAction("disconnect", { position: player?.getCurrentTime() ?? roomRef.current.current_position });
              }
            }, BUFFERING_GRACE_PERIOD_MS);
          }
          if (!remote) setStatus("في انتظار انضمام الطرف الآخر.");
        });
        channel.subscribe(async (state) => {
          if (state === "SUBSCRIBED") {
            setConnection("connected");
            await channel.track({ user_id: user.id, display_name: savedName, online_at: new Date().toISOString() });
            const latest = await refreshRoom();
            if (latest.room.playback_state === "buffering" && playerReadyRef.current) {
              void postAction("ready", { position: playerRef.current?.getCurrentTime() ?? 0 });
            }
          } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
            setConnection("disconnected");
            setStatus("الاتصال بالغرفة تقطع، نعاودوا نحاولوا...");
          }
        });
      } catch (caught) {
        if (alive) setError(caught instanceof Error ? caught.message : "الغرفة غير متاحة.");
      }
    }
    void initialize();
    return () => {
      alive = false;
      if (activeChannel && supabaseRef.current) void supabaseRef.current.removeChannel(activeChannel);
      if (seekTimer.current) clearTimeout(seekTimer.current);
      clearBufferingTimer();
      if (playbackStartTimer.current) clearTimeout(playbackStartTimer.current);
      if (countdownTimer.current) clearInterval(countdownTimer.current);
      if (partnerDisconnectTimer.current) window.clearTimeout(partnerDisconnectTimer.current);
      if (participantHeartbeat.current !== null) window.clearInterval(participantHeartbeat.current);
      if (locationWatchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(locationWatchId.current);
    };
  }, [applySnapshot, code, flashToast, postAction, refreshRoom]);

  useEffect(() => {
    if (messages.length) chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  useEffect(() => {
    const query = window.matchMedia("(orientation: portrait)");
    const update = () => setPortrait(query.matches && window.matchMedia("(max-width: 900px)").matches);
    update();
    query.addEventListener("change", update);
    window.addEventListener("resize", update);
    return () => { query.removeEventListener("change", update); window.removeEventListener("resize", update); };
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
      const player = playerRef.current;
      if (!player) return;
      const current = player.getCurrentTime();
      const total = player.getDuration();
      if (Number.isFinite(current)) setPosition(current);
      if (Number.isFinite(total)) setDuration(total);
    }, 800);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!playerReady || !room?.current_video_id || !channelRef.current) return;
    const heartbeat = window.setInterval(async () => {
      const player = playerRef.current;
      const channel = channelRef.current;
      const latest = roomRef.current;
      if (!player || !channel || !latest || latest.playback_state !== "playing") return;
      await channel.send({ type: "broadcast", event: "heartbeat", payload: { version: latest.state_version, position: player.getCurrentTime(), rate: latest.playback_rate, sentAt: Date.now() } });
    }, 4500);
    return () => window.clearInterval(heartbeat);
  }, [playerReady, room?.current_video_id]);

  useEffect(() => {
    const channel = channelRef.current;
    if (!channel) return;
    const heartbeatListener = channel.on("broadcast", { event: "heartbeat" }, ({ payload }) => {
      const currentRoom = roomRef.current;
      const player = playerRef.current;
      if (!currentRoom || !player || payload?.version !== currentRoom.state_version || currentRoom.playback_state !== "playing") return;
      if (player.getPlayerState() === window.YT?.PlayerState.BUFFERING) return;
      const remotePosition = Number(payload.position) + Math.max(0, (Date.now() - Number(payload.sentAt)) / 1000) * Number(payload.rate || 1);
      if (Math.abs(remotePosition - player.getCurrentTime()) > 1.5) {
        engine.current.markRemoteApply(1200);
        player.seekTo(remotePosition, true);
      }
    });
    return () => { void heartbeatListener; };
  }, [room?.id, userId]);

  useEffect(() => {
    if (!room?.current_video_id || playerRef.current || !hostRef.current) return;
    let cancelled = false;
    async function loadPlayer() {
      if (!window.YT?.Player) {
        await new Promise<void>((resolve, reject) => {
          const existing = document.querySelector<HTMLScriptElement>(`script[src="${YT_SCRIPT}"]`);
          if (existing && window.YT?.Player) { resolve(); return; }
          const priorCallback = window.onYouTubeIframeAPIReady;
          window.onYouTubeIframeAPIReady = () => { priorCallback?.(); resolve(); };
          let script = existing;
          if (!script) { script = document.createElement("script"); script.src = YT_SCRIPT; script.async = true; document.head.appendChild(script); }
          const timeout = window.setTimeout(() => reject(new Error("مشغل YouTube ما تحمّلش.")), 15000);
          script.addEventListener("error", () => { window.clearTimeout(timeout); reject(new Error("تعذر تحميل مشغل YouTube.")); }, { once: true });
        });
      }
      if (cancelled || !hostRef.current || !window.YT?.Player) return;
      const YT = window.YT;
      playerRef.current = new YT.Player(hostRef.current, {
        width: "100%", height: "100%",
        videoId: roomRef.current?.current_video_id ?? undefined,
        playerVars: { autoplay: 0, controls: 0, disablekb: 1, playsinline: 1, rel: 0, origin: window.location.origin, enablejsapi: 1, iv_load_policy: 3 },
        events: {
          onReady: async () => {
            playerReadyRef.current = true;
            setPlayerReady(true);
            const current = roomRef.current;
            if (current?.current_video_id) {
              playerRef.current?.cueVideoById(current.current_video_id, current.current_position);
              await postAction("ready", { position: current.current_position });
              setStatus("الفيديو جاهز.");
            }
          },
          onStateChange: async (event: PlayerStateEvent) => {
            const states = window.YT?.PlayerState;
            const player = playerRef.current;
            if (!states || !player) return;
            const previous = lastPlayerState.current;
            lastPlayerState.current = event.data;
            if (event.data === states.BUFFERING) {
              scheduleBufferingEscalation();
              return;
            }
            clearBufferingTimer();
            if (Date.now() < skipEventsUntil.current || engine.current.isApplyingRemoteState) return;
            if (event.data === states.PLAYING) {
              const active = roomRef.current;
              if (active?.playback_state === "buffering") {
                player.pauseVideo();
                await postAction("ready", { position: player.getCurrentTime() });
                return;
              }
              if (previous === states.BUFFERING && active?.playback_state === "playing") {
                if (engine.current.needsSeek(player.getCurrentTime(), active)) {
                  seekingUntil.current = Date.now() + 1_200;
                  engine.current.markRemoteApply(1_600);
                  player.seekTo(engine.current.sharedPosition(active), true);
                }
                setStatus("استؤنف التشغيل.");
                return;
              }
              if (active?.playback_state !== "playing") await postAction("play", { position: player.getCurrentTime() });
              setStatus("الفيديو يعمل.");
              return;
            }
            if (event.data === states.PAUSED && roomRef.current?.playback_state === "playing") {
              await postAction("pause", { position: player.getCurrentTime() });
              return;
            }
            if (event.data === states.ENDED) await postAction("ended", { position: player.getDuration() });
            if (event.data === states.CUED && roomRef.current?.playback_state === "loading") await postAction("ready", { position: 0 });
          },
          onPlaybackRateChange: (event: { data: number }) => {
            if (Date.now() < skipEventsUntil.current || engine.current.isApplyingRemoteState) return;
            const player = playerRef.current;
            if (player) void postAction("rate", { rate: event.data, position: player.getCurrentTime() });
          },
          onError: () => { setVideoError("هذا الفيديو ما يسمحش بالتضمين، جرّب فيديو آخر من YouTube."); },
        },
      });
    }
    void loadPlayer().catch((caught) => setError(caught instanceof Error ? caught.message : "مشغل الفيديو غير متاح."));
    return () => { cancelled = true; };
  }, [room?.current_video_id, postAction, scheduleBufferingEscalation]);

  async function setRoomVideo() {
    const videoId = extractYouTubeVideoId(videoUrl);
    if (!videoId) { setVideoError("حط رابط YouTube صحيح (watch أو youtu.be أو Shorts). "); return; }
    setVideoError("");
    setBusyVideo(true);
    const result = await postAction("video", { videoId, position: 0 });
    if (result) {
      setVideoUrl("");
      setStatus("جارٍ تحميل الفيديو.");
    }
    setBusyVideo(false);
  }

  function handlePlayPause() {
    const player = playerRef.current;
    if (!player || !room) return;
    skipEventsUntil.current = Date.now() + 1_500;
    const shouldPause = room.playback_state === "playing" || (room.playback_state === "buffering" && room.resume_after_buffering);
    if (shouldPause) {
      player.pauseVideo();
      void postAction("pause", { position: player.getCurrentTime() });
    } else if (room.playback_state !== "buffering") {
      player.playVideo();
      void postAction("play", { position: player.getCurrentTime() });
    }
  }

  function seekBy(delta: number) {
    const player = playerRef.current;
    if (!player) return;
    const target = Math.max(0, Math.min(duration || Number.MAX_SAFE_INTEGER, player.getCurrentTime() + delta));
    seekingUntil.current = Date.now() + 1_200;
    player.seekTo(target, true);
    setPosition(target);
    if (seekTimer.current) clearTimeout(seekTimer.current);
    seekTimer.current = setTimeout(() => void postAction("seek", { position: target }), 260);
  }

  function handleProgress(value: number) {
    const player = playerRef.current;
    if (!player) return;
    seekingUntil.current = Date.now() + 1_200;
    player.seekTo(value, true);
    setPosition(value);
    if (seekTimer.current) clearTimeout(seekTimer.current);
    seekTimer.current = setTimeout(() => void postAction("seek", { position: value }), 350);
  }

  function updateVolume(value: number) {
    const player = playerRef.current;
    if (!player) return;
    setVolume(value);
    if (value === 0) player.mute(); else { player.unMute(); player.setVolume(value); }
    setMuted(value === 0);
  }

  function toggleMute() {
    const player = playerRef.current;
    if (!player) return;
    if (player.isMuted()) { player.unMute(); player.setVolume(volume || 72); setMuted(false); }
    else { player.mute(); setMuted(true); }
  }

  async function changeRate(value: number) {
    setSpeed(value);
    skipEventsUntil.current = Date.now() + 1_500;
    playerRef.current?.setPlaybackRate(value);
    await postAction("rate", { rate: value, position: playerRef.current?.getCurrentTime() ?? position });
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    const content = messageText.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      const response = await fetch(`/api/rooms/${code}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نبعثوا الرسالة.");
      const message = data.message as WatchMessage;
      setMessages((items) => [...items, message]);
      setMessageText("");
      await channelRef.current?.send({ type: "broadcast", event: "chat", payload: { message } });
    } catch (caught) { flashToast(caught instanceof Error ? caught.message : "تعذر إرسال الرسالة."); }
    finally { setSending(false); }
  }

  async function deleteMessage(id: string) {
    const response = await fetch(`/api/rooms/${code}/messages?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!response.ok) { flashToast("تعذر حذف الرسالة."); return; }
    setMessages((items) => items.filter((message) => message.id !== id));
    await channelRef.current?.send({ type: "broadcast", event: "chat-delete", payload: { id } });
  }

  async function leaveRoom() {
    if (locationWatchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(locationWatchId.current);
    locationWatchId.current = null;
    await fetch(`/api/rooms/${code}/locations`, { method: "DELETE" }).catch(() => undefined);
    await fetch(`/api/rooms/${code}/leave`, { method: "POST" }).catch(() => undefined);
    if (supabaseRef.current && channelRef.current) await supabaseRef.current.removeChannel(channelRef.current);
    router.push("/");
  }

  async function copyCode() {
    try { await navigator.clipboard.writeText(code); setCopied(true); window.setTimeout(() => setCopied(false), 1600); }
    catch { flashToast("ما قدرناش ننسخوا الرمز."); }
  }

  async function shareRoom() {
    const url = `${window.location.origin}/room/${code}?name=Asia`;
    if (navigator.share) { try { await navigator.share({ title: "Love Asia", text: "نحبك يا آسيا ❤️", url }); } catch { /* share sheet dismissed */ } }
    else { try { await navigator.clipboard.writeText(url); flashToast("نسخنا رابط الغرفة ❤️"); } catch { flashToast(url); } }
  }

  function startLocationSharing() {
    if (!navigator.geolocation) {
      setLocationStatus("هذا المتصفح لا يدعم تحديد الموقع.");
      return;
    }
    setLocationStatus("بانتظار إذن الموقع من المتصفح...");
    locationWatchId.current = navigator.geolocation.watchPosition(async (position) => {
      try {
        const response = await fetch(`/api/rooms/${code}/locations`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "تعذر حفظ الموقع.");
        setLocationSharing(true);
        setLocationStatus("موقعك ظاهر لأعضاء هذه الغرفة فقط.");
      } catch (caught) {
        setLocationStatus(caught instanceof Error ? caught.message : "تعذر حفظ الموقع.");
      }
    }, (error) => {
      locationWatchId.current = null;
      setLocationSharing(false);
      setLocationStatus(error.code === error.PERMISSION_DENIED ? "لم تسمح بمشاركة موقعك." : "تعذر الحصول على الموقع؛ تحقق من إعدادات الجهاز.");
    }, { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 });
  }

  async function stopLocationSharing() {
    if (locationWatchId.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(locationWatchId.current);
    locationWatchId.current = null;
    setLocationSharing(false);
    setLocationStatus("تم إيقاف مشاركة الموقع.");
    await fetch(`/api/rooms/${code}/locations`, { method: "DELETE" }).catch(() => undefined);
  }

  async function toggleFullscreen() {
    const target = document.querySelector<HTMLElement>(".cinema-room");
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await target?.requestFullscreen();
    } catch { flashToast("ملء الشاشة غير مدعوم هنا."); }
  }

  async function rotateLandscape() {
    try {
      await document.documentElement.requestFullscreen();
      const orientation = screen.orientation as ScreenOrientation & { lock?: (value: string) => Promise<void> };
      await orientation.lock?.("landscape");
    } catch { flashToast("دوّر الهاتف أفقياً للمشاهدة 🍿"); }
  }

  async function chooseReaction(emoji: string) {
    const eventId = crypto.randomUUID();
    setReactions((items) => [...items, { id: eventId, emoji }].slice(-8));
    await channelRef.current?.send({ type: "broadcast", event: "reaction", payload: { emoji, eventId } });
    window.setTimeout(() => setReactions((items) => items.filter((item) => item.id !== eventId)), 2600);
  }

  async function selectTheme(id: string) {
    setLocalTheme(id);
    window.localStorage.setItem("together-theme", id);
    setThemeOpen(false);
  }

  async function changeRoomSetting(key: "host_controls_only" | "allow_guest_video_change", value: boolean) {
    const patch = key === "host_controls_only" ? { host_controls_only: value } : { allow_guest_video_change: value };
    await postAction("setting", { videoId: JSON.stringify(patch) });
    setRoom((current) => current ? { ...current, ...patch } : current);
  }

  return (
    <main className={`cinema-room theme-${theme.id} ${cinema ? "cinema-on" : ""}`} style={{ "--room-tint": theme.color } as React.CSSProperties}>
      <div className="cinema-ambient" />
      <header className="cinema-topbar">
        <button className="brand-lockup room-brand" onClick={() => router.push("/")}><span className="brand-mark"><Clapperboard size={17} /></span><span>{brandName}<span className="brand-dot">.</span></span></button>
        <div className="room-code-wrap"><span className="code-caption">ROOM CODE</span><button className="room-code-pill" onClick={copyCode}>{code} {copied ? <Check size={13} /> : <Copy size={12} />}</button></div>
        <div className="room-top-actions">
          <div className={`connection-pill ${connection}`}><span />{connection === "connected" ? "CONNECTED" : connection === "disconnected" ? "RECONNECTING" : "CONNECTING"}</div>
          <div className="room-people">
            <div className="mini-avatar host-avatar">{currentParticipant?.display_name?.slice(0, 1) ?? "•"}</div>
            {partner ? <div className={`mini-avatar partner-avatar ${!(partner as WatchParticipant & { online?: boolean }).online ? "offline" : ""}`}>{partner.display_name.slice(0, 1)}</div> : <div className="mini-avatar waiting-avatar"><Users size={12} /></div>}
          </div>
          <button className="top-icon-button" onClick={shareRoom} aria-label="Share room"><ArrowLeft className="share-arrow" size={17} /></button>
          <button className="top-icon-button leave-button" onClick={leaveRoom} aria-label="Leave room"><X size={17} /></button>
        </div>
      </header>

      <div className={`cinema-content ${chatOpen ? "with-chat" : ""}`}>
        <section className="player-column">
          <div className="watch-status-line"><div className="watch-title"><span className="film-status-dot" />{room?.current_video_id ? "NOW PLAYING" : "WATCH ROOM"}</div><span className="watch-status-copy">{status}</span></div>
          <div className="player-stage-wrap">
            <div className={`player-stage ${!room?.current_video_id ? "empty-stage" : ""}`}>
              {room?.current_video_id ? <div ref={hostRef} className="youtube-host" /> : <div className="empty-state"><div className="empty-reel"><Clapperboard size={34} /></div><span className="empty-kicker">YOUTUBE</span><h1>أضف فيديو.</h1><p>ألصق رابط YouTube لإضافته للغرفة.</p></div>}
              {room?.current_video_id && (!playerReady || room.playback_state === "loading") && <div className="player-loading"><LoaderCircle className="spin" size={30} /><span>جارٍ تحميل الفيديو...</span></div>}
              {room?.playback_state === "buffering" && <div className="buffer-overlay"><div className="buffer-orbit"><LoaderCircle className="spin" size={27} /></div><b>يوجد تأخير في اتصال {partner?.display_name ?? "الطرف الآخر"}.</b><span>سيستأنف التشغيل بعد عودة الاتصال.</span></div>}
              {countdown > 0 && <div className="countdown-overlay"><span>STARTING IN</span><strong>{countdown}</strong><small>ثوانٍ على بدء التشغيل</small></div>}
              <div className="reaction-layer" aria-live="polite">{reactions.map((item, index) => <span key={item.id} className={`floating-reaction reaction-${index % 5}`}>{item.emoji}</span>)}</div>
              {room?.current_video_id && <div className="player-top-overlay"><div className="watching-live"><span className="live-dot" /> PLAYING</div>{partner ? <span className="partner-watching">{partner.display_name} {((partner as WatchParticipant & { online?: boolean }).online) ? "متصل" : "غير متصل"}</span> : <span className="partner-watching">في انتظار انضمام ضيف.</span>}</div>}
              {room?.current_video_id && <div className="player-control-overlay">
                <div className="progress-row"><span>{formatTime(playbackTime)}</span><input aria-label="Seek video" disabled={controlsLocked} type="range" min={0} max={duration || 100} step={1} value={Math.min(playbackTime, duration || 100)} onChange={(event) => handleProgress(Number(event.target.value))} style={{ "--progress": `${duration ? (playbackTime / duration) * 100 : 0}%` } as React.CSSProperties} /><span>{formatTime(duration)}</span></div>
                <div className="control-row">
                  <div className="control-group"><button className="player-icon-button" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button><input aria-label="Volume" className="volume-slider" type="range" min={0} max={100} value={muted ? 0 : volume} onChange={(event) => updateVolume(Number(event.target.value))} /></div>
                  <div className="main-controls"><button className="player-icon-button" disabled={controlsLocked} onClick={() => seekBy(-10)} aria-label="Back ten seconds"><SkipBack size={19} /><span>10</span></button><button className="play-control" disabled={(room.playback_state === "buffering" && !room.resume_after_buffering) || (room.playback_state !== "playing" && readyCount < 2) || controlsLocked} onClick={handlePlayPause} aria-label={shouldShowPause ? "Pause" : "Play"}>{shouldShowPause ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}</button><button className="player-icon-button" disabled={controlsLocked} onClick={() => seekBy(10)} aria-label="Forward ten seconds"><SkipForward size={19} /><span>10</span></button></div>
                  <div className="control-group right-controls"><select aria-label="Playback speed" disabled={controlsLocked} value={speed} onChange={(event) => void changeRate(Number(event.target.value))}>{[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => <option key={rate} value={rate}>{rate}×</option>)}</select><button className={`player-icon-button ${cinema ? "active" : ""}`} onClick={() => setCinema((value) => !value)} aria-label="Cinema mode"><Sparkles size={17} /></button><button className="player-icon-button" onClick={() => void toggleFullscreen()} aria-label="Fullscreen"><Expand size={17} /></button></div>
                </div>
              </div>}
            </div>
          </div>

          <div className="screen-underbar">
            <div className="underbar-left"><div className="underbar-icon"><Clapperboard size={15} /></div><div><b>{room?.current_video_id ? "الفيديو" : "غرفة المشاهدة"}</b><span>{room?.playback_state === "buffering" ? "في انتظار عودة الاتصال" : partner ? "مشاركان في الغرفة" : "أرسل الرمز للانضمام"}</span></div></div>
            <div className="underbar-actions"><button className="round-action" onClick={() => setChatOpen((value) => !value)} aria-label="Toggle chat"><MessageCircle size={17} /><span>Chat</span></button><button className="round-action" onClick={() => setThemeOpen((value) => !value)} aria-label="Choose theme"><Sparkles size={17} /><span>Theme</span></button><button className="round-action" onClick={() => setSettingsOpen(true)} aria-label="Room settings"><Settings2 size={17} /><span>Settings</span></button></div>
          </div>

          <div className="room-tools">
            <div className="video-url-box"><div className="url-icon"><Link2 size={16} /></div><input aria-label="YouTube link" value={videoUrl} onChange={(event) => { setVideoUrl(event.target.value); setVideoError(""); }} placeholder="الصق رابط YouTube هنا..." onKeyDown={(event) => { if (event.key === "Enter") void setRoomVideo(); }} /><button disabled={!videoUrl.trim() || busyVideo || (!isHost && room?.host_controls_only && !room?.allow_guest_video_change)} onClick={() => void setRoomVideo()}>{busyVideo ? <LoaderCircle className="spin" size={15} /> : <><span>حمّل الفيديو</span><Play size={13} fill="currentColor" /></>}</button></div>
            {videoError && <div className="video-error" role="alert">{videoError}</div>}
            <div className="room-tool-right"><div className="ready-status"><span className={readyCount === 2 ? "ready-check" : "ready-wait"}>{readyCount === 2 ? <Check size={12} /> : <LoaderCircle size={12} className="spin" />}</span><span>{readyCount}/2 جاهزين</span></div><button className="start-together" disabled={!canStart} onClick={handlePlayPause}><Play size={13} fill="currentColor" /> تشغيل</button></div>
          </div>
        </section>

        <AnimatePresence>
          {chatOpen && <motion.aside className="chat-panel" dir="rtl" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} transition={{ duration: .2 }}>
            <div className="chat-header"><div><span className="chat-heading">CHAT</span><small><span className="live-dot" /> {partner ? "عضوان في الغرفة" : "في انتظار ضيف"}</small></div><button className="chat-close" onClick={() => setChatOpen(false)} aria-label="Close chat"><X size={16} /></button></div>
            <div className="chat-messages"><div className="chat-intro"><span className="chat-heart">♥</span><b>رسائل الغرفة</b><p>تظهر الرسائل داخل هذه الغرفة فقط.</p></div>
              {messages.map((message) => <div className={`chat-message ${message.sender_id === userId ? "mine" : "theirs"}`} key={message.id}><div className="message-meta"><b>{message.sender_id === userId ? "أنت" : message.display_name}</b><span>{new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>{message.sender_id === userId && <button onClick={() => void deleteMessage(message.id)} aria-label="Delete message"><X size={12} /></button>}</div><p dir="auto">{message.content}</p></div>)}
              <div ref={chatEndRef} />
            </div>
            <div className="emoji-row">{EMOJIS.map((emoji) => <button key={emoji} onClick={() => void chooseReaction(emoji)}>{emoji}</button>)}</div>
            <form className="chat-compose" onSubmit={sendMessage}><input dir="auto" value={messageText} maxLength={500} onChange={(event) => setMessageText(event.target.value)} placeholder="اكتب رسالة..." aria-label="اكتب رسالة" /><button disabled={!messageText.trim() || sending} aria-label="Send message">{sending ? <LoaderCircle className="spin" size={16} /> : <Send size={16} />}</button></form>
          </motion.aside>}
        </AnimatePresence>
      </div>

      <footer className="cinema-footer"><span>Love Asia</span><span>تنتهي الغرفة {room?.expires_at ? new Date(room.expires_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</span></footer>

      <AnimatePresence>{portrait && <motion.div className="rotate-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><div className="rotate-card"><div className="rotate-phone">▯<i /></div><span className="eyebrow">LANDSCAPE</span><h2>أدر هاتفك أفقياً</h2><p>للمشاهدة على شاشة أوسع.</p><button className="button-primary" onClick={() => void rotateLandscape()}>تدوير الشاشة <Expand size={16} /></button><button className="rotate-dismiss" onClick={() => setPortrait(false)}>متابعة بالوضع الحالي</button></div></motion.div>}</AnimatePresence>

      <AnimatePresence>{themeOpen && <motion.div className="mini-popover theme-popover" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}><div className="popover-title">المظهر <button onClick={() => setThemeOpen(false)}><X size={14} /></button></div><div className="theme-grid">{THEMES.map((item) => <button key={item.id} onClick={() => void selectTheme(item.id)} className={localTheme === item.id ? "chosen" : ""}><i style={{ background: item.color }} />{item.name}{localTheme === item.id && <Check size={12} />}</button>)}</div></motion.div>}</AnimatePresence>

      <AnimatePresence>{settingsOpen && <motion.div className="modal-backdrop settings-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}><motion.section className="room-modal settings-modal" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 10, opacity: 0 }}><button className="modal-close icon-button" onClick={() => setSettingsOpen(false)}><X size={17} /></button><div className="modal-icon"><Settings2 size={21} /></div><div className="eyebrow modal-eyebrow">إعدادات الغرفة</div><h2>إعدادات المشاهدة</h2><p>تغييرات التحكم تخص الغرفة كلها.</p><div className="setting-row"><div><b>Host Controls Only</b><small>المضيف وحده يتحكم بالفيديو</small></div><button className={`switch ${room?.host_controls_only ? "on" : ""}`} disabled={!isHost} onClick={() => void changeRoomSetting("host_controls_only", !room?.host_controls_only)} aria-pressed={room?.host_controls_only}><i /></button></div><div className="setting-row"><div><b>السماح بتغيير الفيديو</b><small>اسمح للطرف الثاني يختار الفيلم</small></div><button className={`switch ${room?.allow_guest_video_change ? "on" : ""}`} disabled={!isHost} onClick={() => void changeRoomSetting("allow_guest_video_change", !room?.allow_guest_video_change)} aria-pressed={room?.allow_guest_video_change}><i /></button></div><div className="location-share"><div><b><MapPin size={14} /> مشاركة موقعي</b><p>تبدأ فقط بعد موافقتك. يُحفظ آخر موقع لأعضاء الغرفة، لا سجلّ الحركة؛ أوقف المشاركة متى شئت.</p>{locationStatus && <small role="status">{locationStatus}</small>}</div><button className="location-button" onClick={() => locationSharing ? void stopLocationSharing() : startLocationSharing()}>{locationSharing ? "إيقاف المشاركة" : "السماح بالموقع"}</button></div><a className="location-map-link" href={`/maps.html?room=${code}`}>فتح الخريطة واختيار الاسم</a><div className="settings-note"><ShieldCheck size={15} /> دخول الغرفة برمزها ما يكفي وحده للتحكم — كل ضيف له جلسة خاصة.</div></motion.section></motion.div>}</AnimatePresence>

      <AnimatePresence>{toast && <motion.div className="toast-message" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{toast}</motion.div>}</AnimatePresence>
      {error && <div className="room-error" role="alert"><span>{error}</span><button onClick={() => setError("")}><X size={14} /></button></div>}
    </main>
  );
}
