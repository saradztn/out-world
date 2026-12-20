"use client";

import { useEffect, useState } from "react";
import {
  Check, CircleHelp, Heart, LoaderCircle, Moon, Palette, Plus, ShieldCheck,
  Sparkles, Sun, Trash2, UserRound,
} from "lucide-react";
import { useTheme } from "@/components/ui/theme-provider";
import type { Member, Profile, ThemeId } from "@/types/app";
import { formatDateTime } from "@/lib/utils/date";

type WritingExample = { id: string; sample: string; created_at: string; consented: boolean };

const themes: Array<{ id: ThemeId; name: string; description: string; colors: [string, string, string] }> = [
  { id: "rose-dream", name: "Rose Dream", description: "ورد دافي ولمسة هادئة", colors: ["#b94f6b", "#fbf5f2", "#f6e6e8"] },
  { id: "galaxy", name: "Galaxy", description: "ليل بنفسجي ونجوم", colors: ["#a17bf2", "#f5f1fc", "#eee7ff"] },
  { id: "midnight", name: "Midnight", description: "أزرق عميق وليل", colors: ["#56a7e8", "#f0f5f9", "#e3f0fb"] },
  { id: "sakura", name: "Sakura", description: "أبيض ووردي خفيف", colors: ["#d87e9d", "#fff8fb", "#f8e8ee"] },
  { id: "dark-luxury", name: "Dark Luxury", description: "أسود ولمعة ذهب", colors: ["#cba96c", "#191817", "#eee4d0"] },
  { id: "ocean", name: "Ocean", description: "موج تركوازي", colors: ["#338d98", "#f3f9f9", "#e1f1f1"] },
  { id: "minimal-light", name: "Minimal Light", description: "أبيض ورمادي نقي", colors: ["#747981", "#fafafa", "#eaebed"] },
  { id: "sunset", name: "Sunset", description: "غروب خوخي ودافي", colors: ["#dc795b", "#fff7f1", "#fae8df"] },
  { id: "aurora", name: "Aurora", description: "ألوان الشفق", colors: ["#548d8d", "#f5f8f6", "#e4f0ec"] },
];
const months = ["جانفي", "فيفري", "مارس", "أفريل", "ماي", "جوان", "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

export function SettingsClient({ member }: { member: Member }) {
  const { preferences, setTheme, setMode, setLanguage, setAccent, setChatWallpaper, setReduceMotion } = useTheme();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [age, setAge] = useState("");
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [location, setLocation] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [examples, setExamples] = useState<WritingExample[]>([]);
  const [exampleText, setExampleText] = useState("");
  const [exampleConsent, setExampleConsent] = useState(false);
  const [savingExample, setSavingExample] = useState(false);
  const [examplesLoading, setExamplesLoading] = useState(true);
  const [exampleError, setExampleError] = useState("");
  const [exampleSaved, setExampleSaved] = useState(false);
  const [selectedSection, setSelectedSection] = useState("appearance");

  useEffect(() => {
    void Promise.all([
      fetch("/api/profile", { cache: "no-store" }).then((response) => response.json()),
      fetch("/api/writing-examples", { cache: "no-store" }).then((response) => response.json()),
    ]).then(([profileResult, exampleResult]) => {
      const current = (profileResult.profile ?? null) as Profile | null;
      setProfile(current);
      setAge(current?.profile_data?.age != null ? String(current.profile_data.age) : "");
      setDay(current?.birthday_day != null ? String(current.birthday_day) : "");
      setMonth(current?.birthday_month != null ? String(current.birthday_month) : "");
      setYear(current?.birthday_year != null ? String(current.birthday_year) : "");
      setLocation(current?.location_label ?? "");
      setExamples(exampleResult.examples ?? []);
    }).catch(() => {
      setProfileError("ما قدرناش نجيبو الإعدادات الشخصية.");
      setExampleError("ما قدرناش نجيبو أمثلة الكتابة.");
    }).finally(() => { setProfileLoading(false); setExamplesLoading(false); });
  }, []);

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault(); setSavingProfile(true); setProfileError(""); setProfileMessage("");
    const toNumber = (value: string) => value.trim() ? Number(value) : null;
    try {
      const payload = {
        birthday_day: toNumber(day),
        birthday_month: toNumber(month),
        birthday_year: toNumber(year),
        location_label: location.trim() || null,
        age: age.trim() ? Number(age) : null,
      };
      const response = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نحفظو الملف الشخصي.");
      setProfile(data.profile); setProfileMessage("تسجّل الملف الشخصي.");
    } catch (caught) { setProfileError(caught instanceof Error ? caught.message : "ما قدرناش نحفظو الملف الشخصي."); }
    finally { setSavingProfile(false); }
  }

  async function addExample(event: React.FormEvent) {
    event.preventDefault(); setExampleError(""); setExampleSaved(false);
    if (!exampleConsent) { setExampleError("لازم توافق على استعمال المثال قبل ما تحفظو."); return; }
    setSavingExample(true);
    try {
      const response = await fetch("/api/writing-examples", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sample: exampleText, consent: true }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نحفظو المثال.");
      setExamples((current) => [data.example, ...current]); setExampleText(""); setExampleConsent(false); setExampleSaved(true);
    } catch (caught) { setExampleError(caught instanceof Error ? caught.message : "ما قدرناش نحفظو المثال."); }
    finally { setSavingExample(false); }
  }

  async function deleteExample(example: WritingExample) {
    const response = await fetch(`/api/writing-examples/${example.id}`, { method: "DELETE" });
    if (!response.ok) { setExampleError("ما قدرناش نمسحوا المثال."); return; }
    setExamples((current) => current.filter((item) => item.id !== example.id));
  }

  const nav = [
    { id: "appearance", label: "المظهر", icon: Palette },
    { id: "profile", label: "ملفي الشخصي", icon: UserRound },
    { id: "writing", label: "أسلوب الكتابة", icon: Sparkles },
    { id: "privacy", label: "الخصوصية", icon: ShieldCheck },
  ];

  return (
    <div className="animate-fade-up space-y-7">
      <header><p className="text-xs font-medium tracking-[.12em] text-accent">كل شيء على راحتكم</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[2.4rem]">الإعدادات</h1><p className="mt-2 text-sm leading-7 text-muted">غيّروا شكل عالمكم، وحددوا وش تحبوا يتخزّن وكيف يتستعمل.</p></header>

      <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="soft-panel h-fit rounded-[1.5rem] p-3 lg:sticky lg:top-[90px]">
          <div className="mb-2 px-3 py-2 text-[.65rem] font-semibold tracking-[.12em] text-muted">إعدادات عالمكم</div>
          {nav.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setSelectedSection(id); document.getElementById(id)?.scrollIntoView({ behavior: preferences.settings.reduceMotion ? "auto" : "smooth", block: "start" }); }} className={`focus-ring flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${selectedSection === id ? "bg-accent-soft font-semibold text-accent-strong" : "text-muted hover:bg-surface-raised hover:text-ink"}`}><Icon size={17}/>{label}</button>)}
          <div className="mt-3 border-t border-line px-3 pt-3"><p className="text-[.65rem] leading-5 text-muted">الحساب الحالي</p><p className="mt-1 text-sm font-semibold">{member.display_name}</p><p className="mt-1 text-[.67rem] text-muted">شخصية المحادثة: آسيا (محاكاة)</p></div>
        </aside>

        <div className="min-w-0 space-y-5">
          <section id="appearance" className="soft-panel scroll-mt-24 rounded-[1.5rem] p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-medium text-accent">كيف تحبوا شكله؟</p><h2 className="mt-1 text-lg font-semibold">الثيم والألوان</h2><p className="mt-1 text-xs leading-6 text-muted">التغيير يبان فوراً وينحفظ لحسابك.</p></div><span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent"><Palette size={18}/></span></div>
            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {themes.map((theme) => <button key={theme.id} onClick={() => setTheme(theme.id)} className={`focus-ring group rounded-[1.1rem] border p-3 text-right transition hover:-translate-y-0.5 ${preferences.theme === theme.id ? "border-accent/50 bg-accent-soft/45 shadow-sm" : "border-line bg-surface-raised/65 hover:border-accent/25"}`}>
                <span className="mb-3 flex h-9 items-center gap-1 overflow-hidden rounded-lg p-1" style={{ backgroundColor: theme.colors[1] }}><i className="h-full w-[38%] rounded-md" style={{ backgroundColor: theme.colors[0] }}/><i className="h-[68%] flex-1 rounded-md" style={{ backgroundColor: theme.colors[2] }}/><i className="h-[68%] w-[22%] rounded-full" style={{ backgroundColor: theme.colors[0], opacity: .42 }}/></span>
                <span className="flex items-center justify-between gap-1"><span className="text-xs font-semibold">{theme.name}</span>{preferences.theme === theme.id && <Check size={14} className="text-accent"/>}</span>
                <span className="mt-1 block text-[.62rem] text-muted">{theme.description}</span>
              </button>)}
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-raised/65 p-4"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-background text-accent">{preferences.mode === "dark" ? <Moon size={17}/> : <Sun size={17}/>}</span><div><p className="text-xs font-semibold">الوضع الليلي</p><p className="mt-1 text-[.65rem] text-muted">مريح للعين بالليل</p></div></div><button role="switch" aria-checked={preferences.mode === "dark"} onClick={() => setMode(preferences.mode === "dark" ? "light" : "dark")} className={`focus-ring relative h-7 w-12 rounded-full transition ${preferences.mode === "dark" ? "bg-accent" : "bg-[#d8d0d1]"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${preferences.mode === "dark" ? "right-1" : "right-6"}`}/></button></div>
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-raised/65 p-4"><span><span className="block text-xs font-semibold">لون مخصص</span><span className="mt-1 block text-[.65rem] text-muted">بدّل لون اللمسات</span></span><input type="color" aria-label="اختر لون مخصص" value={preferences.settings.accent ?? "#b94f6b"} onChange={(event) => setAccent(event.target.value)} className="h-9 w-12 cursor-pointer rounded-lg border-0 bg-transparent"/></label>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="rounded-2xl border border-line bg-surface-raised/65 p-4"><span className="block text-xs font-semibold">خلفية المحادثة</span><span className="mt-1 block text-[.65rem] text-muted">اختار لمسة بسيطة للرسائل</span><select value={preferences.settings.chatWallpaper ?? "plain"} onChange={(event) => setChatWallpaper(event.target.value as "plain" | "mist" | "petal")} className="focus-ring mt-3 h-10 w-full rounded-xl border border-line bg-background px-3 text-xs outline-none"><option value="plain">هادئة</option><option value="mist">ضباب خفيف</option><option value="petal">وردي ناعم</option></select></label>
              <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-surface-raised/65 p-4"><input type="checkbox" checked={Boolean(preferences.settings.reduceMotion)} onChange={(event) => setReduceMotion(event.target.checked)} className="h-4 w-4 accent-[var(--accent)]"/><span><span className="block text-xs font-semibold">تقليل الحركة</span><span className="mt-1 block text-[.65rem] text-muted">يوقف الحركات غير الضرورية</span></span></label>
              {member.persona_id === "raouf" ? <div className="rounded-2xl border border-line bg-surface-raised/65 p-4"><span className="block text-xs font-semibold">لغة الردود</span><span className="mt-1 block text-[.65rem] leading-5 text-muted">الدارجة الجزائرية تبقى لغة محادثة رؤوف.</span><div className="mt-3 flex h-10 items-center rounded-xl border border-line bg-background px-3 text-xs text-muted">دارجة جزائرية</div></div> : <label className="rounded-2xl border border-line bg-surface-raised/65 p-4"><span className="block text-xs font-semibold">لغة الردود</span><span className="mt-1 block text-[.65rem] text-muted">الواجهة عربية، وهذا يبدّل لغة المحادثة فقط</span><select value={preferences.language} onChange={(event) => setLanguage(event.target.value as "ar" | "en")} className="focus-ring mt-3 h-10 w-full rounded-xl border border-line bg-background px-3 text-xs outline-none"><option value="ar">الدارجة الجزائرية</option><option value="en">English</option></select></label>}
            </div>
          </section>

          <section id="profile" className="soft-panel scroll-mt-24 rounded-[1.5rem] p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-medium text-accent">بياناتك تبقى لحسابك</p><h2 className="mt-1 text-lg font-semibold">ملفي الشخصي</h2><p className="mt-1 text-xs leading-6 text-muted">تاريخ الميلاد بلا سنة إذا ما تحبش تضيفها. ما نزيدوش أي معلومة من عندنا.</p></div><span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent"><UserRound size={18}/></span></div>
            {profileLoading ? <div className="mt-5 h-44 animate-pulse rounded-2xl bg-accent-soft/40"/> : <form onSubmit={saveProfile} className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className="mb-1.5 block text-xs font-medium">الاسم</span><input value={member.display_name} readOnly className="h-11 w-full rounded-xl border border-line bg-background/70 px-3 text-sm text-muted"/></label>
                <label className="block"><span className="mb-1.5 block text-xs font-medium">العمر المسجل</span><input type="number" min={0} max={120} value={age} onChange={(event)=>setAge(event.target.value)} placeholder="بدون سنة ميلاد" className="focus-ring h-11 w-full rounded-xl border border-line bg-surface-raised px-3 text-sm outline-none"/></label>
              </div>
              <div><span className="mb-1.5 block text-xs font-medium">تاريخ الميلاد</span><div className="grid grid-cols-[.7fr_1.3fr_1fr] gap-2"><input type="number" min={1} max={31} value={day} onChange={(event)=>setDay(event.target.value)} placeholder="اليوم" aria-label="يوم الميلاد" className="focus-ring h-11 min-w-0 rounded-xl border border-line bg-surface-raised px-3 text-sm outline-none"/><select value={month} onChange={(event)=>setMonth(event.target.value)} aria-label="شهر الميلاد" className="focus-ring h-11 min-w-0 rounded-xl border border-line bg-surface-raised px-3 text-sm outline-none"><option value="">الشهر</option>{months.map((value,index)=><option key={value} value={index+1}>{value}</option>)}</select><input type="number" min={1900} max={2100} value={year} onChange={(event)=>setYear(event.target.value)} placeholder="السنة" aria-label="سنة الميلاد (اختياري)" className="focus-ring h-11 min-w-0 rounded-xl border border-line bg-surface-raised px-3 text-sm outline-none"/></div></div>
              <label className="block"><span className="mb-1.5 block text-xs font-medium">المكان <span className="text-muted">(اختياري)</span></span><input value={location} onChange={(event)=>setLocation(event.target.value)} maxLength={120} placeholder="مدينة أو منطقة" className="focus-ring h-11 w-full rounded-xl border border-line bg-surface-raised px-3 text-sm outline-none placeholder:text-muted/60"/></label>
              {profileError && <p role="alert" className="text-xs text-rose-700">{profileError}</p>}{profileMessage && <p role="status" className="text-xs text-[#63856b]">{profileMessage}</p>}
              <div className="flex justify-end border-t border-line pt-4"><button type="submit" disabled={savingProfile} className="focus-ring inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50">{savingProfile?<LoaderCircle size={14} className="animate-spin"/>:<Check size={14}/>}حفظ المعلومات</button></div>
            </form>}
            <p className="mt-3 text-[.65rem] leading-5 text-muted">{profile ? "آخر تعديل محفوظ بأمان." : "ما زال ما كاينش ملف شخصي محفوظ. تقدر تضيف معلوماتك وقت ما تحب."}</p>
          </section>

          <section id="writing" className="soft-panel scroll-mt-24 rounded-[1.5rem] p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-medium text-accent">يتعلّم النبرة، ماشي الحقائق</p><h2 className="mt-1 text-lg font-semibold">أمثلة على أسلوبك</h2><p className="mt-1 max-w-xl text-xs leading-6 text-muted">الأمثلة اللي تضيفها هنا تبقى خاصة بحسابك، وتستعمل فقط حتى تقرّب نبرة الكتابة. تقدر تمسحها في أي وقت.</p></div><span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent"><Sparkles size={18}/></span></div>
            <form onSubmit={addExample} className="mt-5 space-y-3">
              <textarea value={exampleText} onChange={(event)=>setExampleText(event.target.value)} maxLength={1200} minLength={12} rows={4} placeholder="حط مثال على طريقة كلامك…" className="focus-ring w-full resize-y rounded-xl border border-line bg-surface-raised px-3.5 py-3 text-sm leading-6 outline-none placeholder:text-muted/60"/>
              <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-5 text-muted"><input type="checkbox" checked={exampleConsent} onChange={(event)=>setExampleConsent(event.target.checked)} className="mt-1 accent-[var(--accent)]"/><span>أوافق على استعمال هذا المثال لتحسين أسلوب الرد فقط. ما يتعاملش معاه النظام على أنه ذكرى أو معلومة واقعية.</span></label>
              {exampleError && <p role="alert" className="text-xs text-rose-700">{exampleError}</p>}{exampleSaved && <p role="status" className="text-xs text-[#63856b]">تحفظ المثال.</p>}
              <div className="flex justify-end"><button type="submit" disabled={savingExample || !exampleText.trim()} className="focus-ring inline-flex items-center gap-2 rounded-xl border border-line bg-surface-raised px-4 py-2.5 text-xs font-semibold transition hover:border-accent/30 hover:text-accent disabled:opacity-50">{savingExample?<LoaderCircle size={14} className="animate-spin"/>:<Plus size={14}/>}حفظ بموافقتي</button></div>
            </form>
            <div className="mt-4 space-y-2">{examplesLoading ? <div className="h-16 animate-pulse rounded-xl bg-accent-soft/35"/> : examples.length ? examples.map((example)=><article key={example.id} className="flex items-start gap-3 rounded-xl border border-line bg-background/45 p-3.5"><span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"><Heart size={13}/></span><div className="min-w-0 flex-1"><p className="line-clamp-3 whitespace-pre-wrap text-xs leading-6 text-muted">{example.sample}</p><time className="mt-1 block text-[.62rem] text-muted/75">{formatDateTime(example.created_at)}</time></div><button onClick={()=>void deleteExample(example)} title="حذف المثال" className="focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-rose-50 hover:text-rose-700"><Trash2 size={14}/></button></article>) : <p className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">ما ضفت حتى مثال بعد.</p>}</div>
          </section>

          <section id="privacy" className="soft-panel scroll-mt-24 rounded-[1.5rem] p-5 sm:p-7">
            <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#e7f0e8] text-[#6d9375]"><ShieldCheck size={18}/></span><div><p className="text-xs font-medium text-[#6d9375]">خصوصيتكم قبل كل شيء</p><h2 className="mt-1 text-lg font-semibold">وش يصرا لمعلوماتكم؟</h2><ul className="mt-3 space-y-2 text-xs leading-6 text-muted"><li className="flex gap-2"><Check size={14} className="mt-1 shrink-0 text-[#6d9375]"/>كل حساب يشوف ملفه ومحادثاته وذكرياته الخاصة فقط.</li><li className="flex gap-2"><Check size={14} className="mt-1 shrink-0 text-[#6d9375]"/>الذكرى المشتركة ما تدخلش للمحادثة حتى يوافق صاحبها وحساب آخر.</li><li className="flex gap-2"><Check size={14} className="mt-1 shrink-0 text-[#6d9375]"/>المحادثة ترسل الرسالة الحالية، جزءاً قصيراً من السياق، والذكريات المرتبطة فقط إلى مزوّد الذكاء الاصطناعي المهيأ عندكم.</li><li className="flex gap-2"><Check size={14} className="mt-1 shrink-0 text-[#6d9375]"/>مفاتيح API تبقى في الخادم ولا تظهر في المتصفح.</li><li className="flex gap-2"><CircleHelp size={14} className="mt-1 shrink-0 text-amber-700"/>إذا كان Gemini على الخطة المجانية، توثيق Google يقول إن المحتوى قد يُستخدم لتحسين المنتجات. راجعوا <a href="https://ai.google.dev/gemini-api/docs/pricing" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-accent-strong">شروط Google</a> قبل إرسال أي معلومات حساسة.</li></ul></div></div>
            <div className="mt-5 rounded-xl border border-line bg-background/55 p-3.5 text-[.68rem] leading-5 text-muted"><CircleHelp size={14} className="ml-1 inline text-accent"/> ما تضيفوش معلومات تخص أصحاب آخرين إلا إذا وافقوا على مشاركتها.</div>
          </section>
        </div>
      </div>
    </div>
  );
}
