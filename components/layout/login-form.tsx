"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Eye, EyeOff, Heart, LockKeyhole, ShieldCheck, Sparkles } from "lucide-react";

export function LoginForm({ configured, confirmedRegistration = false }: { configured: boolean; confirmedRegistration?: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "signup" | "identity">("login");
  const [personaId, setPersonaId] = useState<"raouf" | "asia">("raouf");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(confirmedRegistration
    ? "تم تأكيد بريدك. سجّل الدخول بالبريد وكلمة السر."
    : "");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      if (mode === "identity") {
        const claimResponse = await fetch("/api/auth/claim-persona", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ personaId }),
        });
        const claimResult = await claimResponse.json();
        if (!claimResponse.ok) throw new Error(claimResult.error ?? "تعذر اختيار الهوية.");
        router.replace("/world");
        router.refresh();
        return;
      }

      const response = await fetch(mode === "signup" ? "/api/auth/signup" : "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "تعذر إكمال الطلب، جرّب مرة أخرى.");
      if (result.requiresPersona) {
        setSuccess(result.message ?? "اختر هويتك للمتابعة.");
        setMode("identity");
        setPassword("");
      } else if (mode === "signup") {
        setSuccess(result.message ?? "افحص بريدك أو سجّل الدخول بعد إيقاف تأكيد البريد.");
        setMode("login");
        setPassword("");
      } else {
        router.replace("/world");
        router.refresh();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "صار مشكل صغير. جرّب مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app-backdrop relative min-h-screen overflow-hidden px-4 py-5 sm:px-7 sm:py-7">
      <div className="pointer-events-none absolute -right-24 top-16 h-72 w-72 rounded-full bg-accent/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 left-10 h-80 w-80 rounded-full bg-[#e9c1ad]/25 blur-3xl" />

      <header className="relative z-10 mx-auto flex max-w-[1440px] items-center justify-between">
        <a href="/login" className="flex items-center gap-3" aria-label="OUR WORLD">
          <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/70 bg-white/70 text-accent shadow-sm">
            <Heart size={19} fill="currentColor" strokeWidth={1.7} />
          </span>
          <span className="leading-tight">
            <span className="display-serif block text-[1.03rem] font-bold tracking-[.12em]">OUR WORLD</span>
            <span className="mt-1 block text-[.65rem] tracking-[.13em] text-muted">BUILT BY RAOUF</span>
          </span>
        </a>
        <div className="hidden items-center gap-2 rounded-full border border-line bg-surface/80 px-3.5 py-2 text-xs text-muted shadow-sm sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-[#8aa58c]" />
          حسابا رؤوف وآسيا فقط
        </div>
      </header>

      <div className="relative z-10 mx-auto grid min-h-[calc(100svh-110px)] max-w-[1440px] items-center gap-10 py-8 lg:grid-cols-[1.02fr_.98fr] lg:gap-16 lg:py-10">
        <motion.section
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: "easeOut" }}
          className="order-2 mx-auto w-full max-w-[560px] lg:order-1 lg:mx-0 lg:pr-5"
        >
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-accent/15 bg-accent-soft/65 px-3.5 py-2 text-xs font-medium text-accent-strong">
            <Sparkles size={14} /> من رؤوف إلى آسيا
          </div>
          <h1 className="max-w-xl text-[2.8rem] font-medium leading-[1.2] tracking-[-.045em] sm:text-[3.6rem] lg:text-[4.1rem]">
            أنا رؤوف،<br />
            <span className="display-serif font-semibold text-accent">وهذا عالمنا.</span>
          </h1>
          <p className="mt-6 max-w-[460px] text-base leading-8 text-muted sm:text-lg sm:leading-9">
            أنشأتُ هذا المكان بنفسي لي ولآسيا. أنشئ حسابك ببريدك وكلمة السر، ثم اختر: رؤوف أو آسيا.
          </p>
          <div className="mt-9 flex items-center gap-4 border-t border-line pt-6 text-sm text-muted">
            <span className="flex -space-x-2 space-x-reverse" aria-hidden="true">
              <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-background bg-[#f3dce0] text-sm font-semibold text-[#884553]">ر</span>
              <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-background bg-[#eadff7] text-sm font-semibold text-[#72569b]">آ</span>
            </span>
            <span>رؤوف <span className="px-1 text-accent/70">&</span> آسيا <span className="mx-1 text-accent">·</span> وبس</span>
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 22, scale: .985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.7, delay: .08, ease: "easeOut" }}
          className="order-1 mx-auto w-full max-w-[500px] lg:order-2 lg:mx-0 lg:justify-self-center"
        >
          <div className="relative">
            <div className="pointer-events-none absolute -left-8 -top-10 hidden h-24 w-24 rounded-full border border-accent/15 sm:block" />
            <div className="glass-panel relative overflow-hidden rounded-[2rem] p-6 sm:p-9">
              <div className="pointer-events-none absolute -left-12 -top-14 h-40 w-40 rounded-full bg-accent/10 blur-2xl" />
              <div className="relative">
                <div className="mb-7 flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium tracking-[.13em] text-accent">OUR WORLD · رؤوف وآسيا</p>
                    <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-[1.7rem]">{mode === "identity" ? "من أنت؟" : mode === "signup" ? "إنشاء حساب" : "تسجيل الدخول"}</h2>
                  </div>
                  <span className="grid h-12 w-12 place-items-center rounded-[1.15rem] bg-accent-soft text-accent">
                    <Heart size={21} strokeWidth={1.7} />
                  </span>
                </div>
                <p className="-mt-3 mb-5 text-xs leading-6 text-muted">
                  {mode === "identity"
                    ? "اختر هويتك للمتابعة. لا يوجد خيار عضو أو هوية ثالثة."
                    : mode === "signup"
                      ? "اكتب بريدك الإلكتروني واختر كلمة سر؛ بعد إنشاء الحساب اختر رؤوف أو آسيا."
                      : "أنشئ حسابك ببريدك وكلمة سر، أو ادخل إذا عندك حساب مسبقًا."}
                </p>

                <form onSubmit={handleSubmit} className="space-y-4.5">
                  {mode === "identity" ? (
                    <fieldset>
                      <legend className="mb-3 text-sm font-medium">اختر حسابك</legend>
                      <div className="grid grid-cols-2 gap-3">
                        {([
                          { id: "raouf", label: "رؤوف", initial: "ر" },
                          { id: "asia", label: "آسيا", initial: "آ" },
                        ] as const).map((item) => (
                          <label key={item.id} className={`focus-within:ring-2 focus-within:ring-accent/40 flex cursor-pointer items-center gap-3 rounded-2xl border p-4 transition ${personaId === item.id ? "border-accent bg-accent-soft/70" : "border-line bg-surface-raised/70"}`}>
                            <input className="sr-only" type="radio" name="personaId" value={item.id} checked={personaId === item.id} onChange={() => setPersonaId(item.id)} />
                            <span className="grid h-10 w-10 place-items-center rounded-full bg-white/80 text-sm font-semibold text-accent">{item.initial}</span>
                            <span className="font-medium">{item.label}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ) : (
                    <>
                      <label className="block">
                        <span className="mb-2 block text-sm font-medium">البريد الإلكتروني</span>
                        <span className="relative block">
                          <input
                            autoComplete="email"
                            inputMode="email"
                            type="email"
                            required
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            placeholder="name@example.com"
                            dir="ltr"
                            className="focus-ring h-13 w-full rounded-2xl border border-line bg-surface-raised/80 px-4 text-left text-sm outline-none transition placeholder:text-muted/60 focus:border-accent/50"
                          />
                        </span>
                      </label>

                      <label className="block">
                        <span className="mb-2 flex items-center justify-between text-sm font-medium">
                          <span>كلمة السر</span>
                          <LockKeyhole size={14} className="text-muted" />
                        </span>
                        <span className="relative block">
                          <input
                            autoComplete={mode === "signup" ? "new-password" : "current-password"}
                            type={showPassword ? "text" : "password"}
                            required
                            minLength={mode === "signup" ? 8 : undefined}
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            placeholder={mode === "signup" ? "8 أحرف على الأقل" : "••••••••••"}
                            dir="ltr"
                            className="focus-ring h-13 w-full rounded-2xl border border-line bg-surface-raised/80 px-4 pl-12 text-left text-sm outline-none transition placeholder:text-muted/55 focus:border-accent/50"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((visible) => !visible)}
                            aria-label={showPassword ? "إخفاء كلمة السر" : "إظهار كلمة السر"}
                            className="focus-ring absolute left-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-accent-soft hover:text-accent"
                          >
                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </span>
                      </label>
                    </>
                  )}

                  {error && <p role="alert" className="rounded-xl border border-rose-200/70 bg-rose-50/80 px-3.5 py-3 text-sm leading-6 text-rose-700">{error}</p>}
                  {success && <p role="status" className="rounded-xl border border-emerald-200/70 bg-emerald-50/80 px-3.5 py-3 text-sm leading-6 text-emerald-900">{success}</p>}
                  {!configured && (
                    <p className="rounded-xl border border-amber-200/70 bg-amber-50/70 px-3.5 py-3 text-xs leading-6 text-amber-900">
                      لم يكتمل إعداد Supabase لهذا النشر بعد. أضف إعداداته في لوحة الاستضافة؛ لا يوجد حساب تجريبي هنا.
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !configured}
                    className="focus-ring group mt-2 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-accent px-5 font-semibold text-white shadow-[0_10px_24px_color-mix(in_srgb,var(--accent)_24%,transparent)] transition hover:-translate-y-0.5 hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                  >
                    {loading ? "لحظة برك…" : mode === "identity" ? "متابعة" : mode === "signup" ? "إنشاء الحساب" : "دخول"}
                    {!loading && <ArrowLeft size={17} className="transition-transform group-hover:-translate-x-1" />}
                  </button>
                </form>

                {mode !== "identity" && (
                  <p className="mt-4 text-center text-sm text-muted">
                    {mode === "signup" ? "عندك حساب؟" : "ما عندكش حساب؟"}{" "}
                    <button
                      type="button"
                      onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); setSuccess(""); }}
                      className="focus-ring rounded font-semibold text-accent underline-offset-4 hover:underline"
                    >
                      {mode === "signup" ? "سجّل الدخول" : "أنشئ حسابًا جديدًا"}
                    </button>
                  </p>
                )}

                <div className="mt-6 flex items-start gap-2.5 border-t border-line pt-5 text-xs leading-6 text-muted">
                  <ShieldCheck size={16} className="mt-1 shrink-0 text-[#6f9976]" />
                  <span>اختر رؤوف أو آسيا؛ لكل هوية حساب واحد. Supabase يتحقق من كلمة السر ويحفظها بأمان.</span>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-5 -right-4 hidden items-center gap-2 rounded-2xl border border-white/80 bg-white/85 px-4 py-3 text-xs text-muted shadow-lg backdrop-blur sm:flex">
              <Heart size={13} fill="currentColor" className="text-accent/80" />
              للحظاتكم، مش للناس كامل
            </div>
          </div>
        </motion.section>
      </div>
      <footer className="relative z-10 mx-auto flex max-w-[1440px] items-center justify-between border-t border-line/70 pt-4 text-[.68rem] text-muted/80">
        <span>OUR WORLD <span className="text-accent">♥</span></span>
        <span>مساحة رؤوف وآسيا فقط.</span>
      </footer>
    </main>
  );
}
