"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Check, Clapperboard, Copy, Heart, Link2, LoaderCircle, LockKeyhole, Play, Popcorn, Sparkles, Users, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { ensureGuestSession } from "@/lib/supabase/guest";
import type { WatchRoom } from "@/lib/watch/types";

type Intent = "create" | "join" | null;
const invitationText = "بعيدين عن بعض، لكن نتفرجو مع بعض ❤️";
const brandName = (process.env.NEXT_PUBLIC_APP_NAME || "TOGETHER 🍿").replace(/\s*🍿$/, "").trim() || "TOGETHER";

export default function TogetherHome() {
  const router = useRouter();
  const [intent, setIntent] = useState<Intent>(null);
  const [name, setName] = useState("Raouf");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  function openModal(next: Exclude<Intent, null>) {
    setIntent(next);
    setError("");
    setCode("");
  }

  async function createRoom() {
    setBusy(true);
    setError("");
    try {
      await ensureGuestSession();
      const response = await fetch("/api/rooms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ displayName: name }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش ننشئوا الغرفة.");
      const room = data.room as WatchRoom;
      window.localStorage.setItem("together-display-name", name);
      router.push(`/room/${room.room_code}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "الغرفة غير متاحة الآن.");
    } finally {
      setBusy(false);
    }
  }

  async function joinRoom() {
    setBusy(true);
    setError("");
    try {
      await ensureGuestSession();
      const response = await fetch("/api/rooms/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ displayName: name, code }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش ندخلوا للغرفة.");
      window.localStorage.setItem("together-display-name", name);
      router.push(`/room/${data.room.room_code}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "الرمز غير صحيح أو الغرفة انتهت.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(`${invitationText}\n${window.location.origin}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { setError("ما قدرناش ننسخوا الرابط من هذا المتصفح."); }
  }

  return (
    <main className="together-home">
      <div className="home-grain" aria-hidden="true" />
      <div className="home-orbit orbit-one" aria-hidden="true" />
      <div className="home-orbit orbit-two" aria-hidden="true" />
      <header className="home-topbar">
        <Link className="brand-lockup" href="/" aria-label="Together home"><span className="brand-mark"><Popcorn size={19} /></span><span>{brandName}<span className="brand-dot">.</span></span></Link>
        <div className="topbar-status"><span className="status-dot" /> PRIVATE CINEMA <span className="status-divider">/</span> TWO SEATS</div>
        <div className="profile-chip"><span className="profile-avatar">{name.charAt(0).toUpperCase()}</span><span>{name}</span><span className="live-dot" /></div>
      </header>

      <section className="home-hero">
        <motion.div className="hero-copy" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .7, ease: "easeOut" }}>
          <div className="eyebrow"><Sparkles size={13} /> YOUR LITTLE PRIVATE CINEMA</div>
          <h1>{brandName}<span className="hero-popcorn">🍿</span></h1>
          <p className="hero-subtitle">بعيدين عن بعض،<br /><span>لكن نتفرجو مع بعض</span> <Heart size={19} fill="currentColor" /></p>
          <p className="hero-description">فيلمكم المفضل، نفس اللحظة، حتى لو بيناتكم مدن.</p>
          <div className="hero-actions">
            <motion.button whileHover={{ y: -2, scale: 1.02 }} whileTap={{ scale: .98 }} className="button-primary" onClick={() => openModal("create")}><Play size={17} fill="currentColor" /> Create a Room <ArrowUpRight size={17} /></motion.button>
            <motion.button whileHover={{ y: -2 }} whileTap={{ scale: .98 }} className="button-secondary" onClick={() => openModal("join")}><Link2 size={17} /> Join a Room</motion.button>
          </div>
          <div className="privacy-note"><LockKeyhole size={14} /> بلا حساب، بلا كلمة سر — غير أنت وصاحبك.</div>
        </motion.div>

        <motion.div className="cinema-art" initial={{ opacity: 0, scale: .94, x: 15 }} animate={{ opacity: 1, scale: 1, x: 0 }} transition={{ duration: .85, delay: .12 }}>
          <div className="art-glow" />
          <div className="art-frame">
            <div className="art-sky"><div className="art-moon" /><div className="art-star star-a" /><div className="art-star star-b" /><div className="art-star star-c" /><div className="art-hill hill-back" /><div className="art-hill hill-front" /></div>
            <div className="art-screen-top"><span><span className="live-dot" /> LIVE TOGETHER</span><span>00:42:18</span></div>
            <div className="art-center-play"><Play size={21} fill="currentColor" /></div>
            <div className="art-caption"><span className="caption-line" /><span className="caption-line short" /></div>
            <div className="art-controls"><span className="art-control-play"><Play size={12} fill="currentColor" /></span><div className="art-progress"><i /></div><span>42:18 / 1:58:06</span><span className="art-fullscreen">⛶</span></div>
          </div>
          <div className="watching-card"><div className="watching-avatars"><span>R</span><span>A</span></div><div><b>Raouf & Asia</b><small>watching together</small></div><div className="watching-heart">♥</div></div>
          <div className="floating-popcorn">🍿</div>
          <div className="floating-heart">♥</div>
        </motion.div>
      </section>

      <section className="home-bottom">
        <div className="feature-item"><span className="feature-icon"><Users size={16} /></span><div><b>غرفة لشخصين</b><small>مساحة خاصة ليكم فقط</small></div></div>
        <div className="feature-item"><span className="feature-icon"><Clapperboard size={16} /></span><div><b>مزامنة حقيقية</b><small>تشغيل وتوقيف مع بعض</small></div></div>
        <div className="feature-item"><span className="feature-icon"><Heart size={16} /></span><div><b>حتى لو بعيدين</b><small>كل واحد في بلاصتو</small></div></div>
        <button className="invite-link" onClick={copyInvite}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copied" : "Share Together"}</button>
      </section>
      <footer className="home-footer"><span>MADE FOR YOUR MOVIE NIGHTS</span><span>TOGETHER © 2026</span></footer>

      <AnimatePresence>
        {intent && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setIntent(null); }}>
          <motion.section className="room-modal" initial={{ opacity: 0, y: 18, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: .98 }} transition={{ duration: .2 }} role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <button className="modal-close icon-button" onClick={() => setIntent(null)} aria-label="Close"><X size={18} /></button>
            <div className="modal-icon">{intent === "create" ? <Popcorn size={23} /> : <Link2 size={22} />}</div>
            <div className="eyebrow modal-eyebrow">{intent === "create" ? "A CINEMA FOR TWO" : "YOUR INVITATION AWAITS"}</div>
            <h2 id="modal-title">{intent === "create" ? "خلّينا نوجدولكم بلاصة." : "عندك رمز الغرفة؟"}</h2>
            <p>{intent === "create" ? "أنشئ غرفة خاصة وابعث الرمز للي تحب تتفرج معاه." : "دخل الرمز اللي وصلك باش تلتحق بالمشاهدة."}</p>
            <label className="field-label" htmlFor="display-name">اسم العرض</label>
            <div className="name-options" role="group" aria-label="Display name">
              {["Raouf", "Asia"].map((option) => <button type="button" key={option} className={`name-option ${name === option ? "selected" : ""}`} onClick={() => setName(option)}>{name === option && <Check size={13} />}{option}</button>)}
              <input id="display-name" aria-label="Custom display name" maxLength={24} value={name} onChange={(event) => setName(event.target.value)} placeholder="اسم آخر" />
            </div>
            {intent === "join" && <><label className="field-label" htmlFor="room-code">رمز الغرفة</label><input id="room-code" className="code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="00000000" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} /></>}
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="button-primary modal-submit" disabled={busy || !name.trim() || (intent === "join" && code.length !== 8)} onClick={intent === "create" ? createRoom : joinRoom}>
              {busy ? <LoaderCircle className="spin" size={17} /> : intent === "create" ? <><Play size={16} fill="currentColor" /> Create a Room <ArrowUpRight size={16} /></> : <>Join the Cinema <ArrowUpRight size={16} /></>}
            </button>
            <div className="modal-safe"><LockKeyhole size={13} /> جلسة ضيف مؤقتة — ما كاش تسجيل.</div>
          </motion.section>
        </motion.div>}
      </AnimatePresence>
    </main>
  );
}
