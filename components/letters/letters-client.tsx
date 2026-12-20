"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Clock3, Feather, Heart, LoaderCircle, LockKeyhole, MailOpen, Pencil, Plus, Search, Share2, Trash2, X } from "lucide-react";
import type { Member, SavedLetter } from "@/types/app";
import { formatDateTime } from "@/lib/utils/date";

type LetterFilter = "all" | "private" | "shared";

export function LettersClient({ member }: { member: Member }) {
  const [letters, setLetters] = useState<SavedLetter[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SavedLetter | null>(null);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState<"private" | "shared">("private");
  const [consent, setConsent] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<LetterFilter>("all");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/letters", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نجيبو الرسائل.");
      setLetters(data.letters ?? []);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "ما قدرناش نجيبو الرسائل."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    fetch("/api/letters", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "ما قدرناش نجيبو الرسائل.");
        if (active) setLetters(data.letters ?? []);
      })
      .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "ما قدرناش نجيبو الرسائل."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const visible = useMemo(() => letters.filter((letter) => {
    if (filter !== "all" && letter.visibility !== filter) return false;
    return !search.trim() || `${letter.title} ${letter.content}`.toLocaleLowerCase("ar").includes(search.trim().toLocaleLowerCase("ar"));
  }), [letters, filter, search]);

  function openCreate() { setEditing(null); setTitle(""); setContent(""); setVisibility("private"); setConsent(false); setError(""); setModalOpen(true); }
  function openEdit(letter: SavedLetter) { setEditing(letter); setTitle(letter.title); setContent(letter.content); setVisibility(letter.visibility); setConsent(false); setError(""); setModalOpen(true); }
  function closeModal() { if (!saving) setModalOpen(false); }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (visibility === "shared" && !consent) { setError("أكد موافقتك قبل ما تخليها مشتركة."); return; }
    setSaving(true); setError("");
    try {
      const response = await fetch(editing ? `/api/letters/${editing.id}` : "/api/letters", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content, visibility, ...(visibility === "shared" ? { consent: true } : {}) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نحفظو الرسالة.");
      setModalOpen(false); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "ما قدرناش نحفظو الرسالة."); }
    finally { setSaving(false); }
  }

  async function approve(letter: SavedLetter) {
    const response = await fetch(`/api/letters/${letter.id}/approve`, { method: "POST" });
    if (!response.ok) { setError("ما قدرناش نسجلو الموافقة."); return; }
    await load();
  }

  async function remove(letter: SavedLetter) {
    if (!window.confirm(`تمسح «${letter.title}»؟`)) return;
    const response = await fetch(`/api/letters/${letter.id}`, { method: "DELETE" });
    if (!response.ok) { setError("ما قدرناش نمسحوا الرسالة."); return; }
    setLetters((current) => current.filter((item) => item.id !== letter.id));
  }

  return (
    <div className="animate-fade-up space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-medium tracking-[.12em] text-accent">كلام ينكتب على رواقة</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[2.4rem]">رسائلنا</h1><p className="mt-2 max-w-xl text-sm leading-7 text-muted">اكتبوا كلمة، فكرة، ولا رسالة تبقى لوقت آخر. المشاركة ما تصراش بلا موافقة الطرفين.</p></div>
        <button onClick={openCreate} className="focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-strong"><Plus size={17} /> رسالة جديدة</button>
      </header>

      <div className="soft-panel flex flex-col gap-3 rounded-[1.5rem] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <label className="relative block flex-1 sm:max-w-[380px]"><Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="دور في الرسائل…" className="focus-ring h-11 w-full rounded-xl border border-line bg-background/60 pr-10 pl-3 text-sm outline-none placeholder:text-muted/70"/></label>
        <div className="flex gap-1 rounded-xl bg-background/65 p-1">{([{id:"all",label:"كلّها"},{id:"private",label:"خاصة"},{id:"shared",label:"مشتركة"}] as const).map((item)=><button key={item.id} onClick={()=>setFilter(item.id)} className={`focus-ring rounded-lg px-3.5 py-2 text-xs transition ${filter===item.id?"bg-surface-raised font-semibold text-accent-strong shadow-sm":"text-muted hover:text-ink"}`}>{item.label}</button>)}</div>
      </div>
      {error && !modalOpen && <p role="status" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

      {loading ? <div className="grid gap-4 md:grid-cols-2">{[1,2].map((n)=><div key={n} className="h-60 animate-pulse rounded-[1.5rem] bg-accent-soft/45"/> )}</div> : visible.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((letter, index) => {
            const own = letter.owner_id === member.user_id;
            const pending = letter.visibility === "shared" && letter.share_status === "pending";
            const canEdit = own && (letter.visibility === "private" || pending);
            return <article key={letter.id} className={`relative overflow-hidden rounded-[1.5rem] border border-[#e5d7c8] bg-[#fffaf1] p-5 text-[#483b34] shadow-[0_9px_28px_rgba(85,59,37,.06)] ${index % 3 === 1 ? "xl:translate-y-4" : ""}`}>
              <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-[#d7ab82] via-[#e8d1b5] to-transparent" />
              <div className="flex items-start justify-between gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-[1rem] bg-[#f2e5d2] text-[#a87953]">{letter.visibility === "private" ? <Feather size={18}/> : <Share2 size={17}/>}</span>
                <div className="flex items-center gap-1">{canEdit && <button onClick={()=>openEdit(letter)} title="تعديل" className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-[#9a8375] hover:bg-[#f1e5d4] hover:text-[#815a3e]"><Pencil size={14}/></button>}{own && <button onClick={()=>void remove(letter)} title="حذف" className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-[#9a8375] hover:bg-rose-50 hover:text-rose-700"><Trash2 size={14}/></button>}</div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2"><h2 className="text-base font-semibold">{letter.title}</h2><time className="shrink-0 text-[.63rem] text-[#9a8980]">{formatDateTime(letter.created_at)}</time></div>
              <div className="my-3 h-px w-full bg-[#eadfd1]" />
              <p className="min-h-[84px] whitespace-pre-wrap text-xs leading-7 text-[#75675e]">{letter.content}</p>
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#eadfd1] pt-3">
                {letter.visibility === "private" ? <span className="flex items-center gap-1.5 text-[.67rem] text-[#948174]"><LockKeyhole size={13}/> خاصة بحسابك</span> : pending ? <span className="flex items-center gap-1.5 text-[.67rem] text-[#987542]"><Clock3 size={13}/>{own ? "تستنى موافقة الطرف الآخر" : "رسالة تنتظر رأيك"}</span> : <span className="flex items-center gap-1.5 text-[.67rem] text-[#68856d]"><Heart size={13}/> مشتركة بموافقة الاثنين</span>}
                {pending && !own && <button onClick={()=>void approve(letter)} className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[.67rem] font-semibold text-[#795c33] shadow-sm hover:bg-[#f6e9d2]"><Check size={13}/> أوافق</button>}
              </div>
            </article>;
          })}
        </div>
      ) : <div className="soft-panel flex min-h-[300px] flex-col items-center justify-center rounded-[1.7rem] px-5 py-10 text-center"><span className="grid h-14 w-14 place-items-center rounded-[1.3rem] bg-[#f2e5d2] text-[#a87953]"><MailOpen size={23}/></span><h2 className="mt-4 text-lg font-semibold">{search ? "ما لقينا حتى رسالة" : "ما كاين حتى رسالة محفوظة."}</h2><p className="mt-2 max-w-sm text-xs leading-6 text-muted">{search ? "جرّب كلمة أخرى." : "اكتبوا أول كلمة تحبوا تحتفظوا بها."}</p>{!search && <button onClick={openCreate} className="focus-ring mt-4 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white"><Plus size={15}/> رسالة جديدة</button>}</div>}

      {modalOpen && <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#201719]/35 p-0 backdrop-blur-sm sm:items-center sm:p-5" onMouseDown={(event)=>{if(event.target===event.currentTarget)closeModal();}}><div role="dialog" aria-modal="true" aria-labelledby="letter-title" className="glass-panel max-h-[92svh] w-full overflow-y-auto rounded-t-[1.7rem] p-5 shadow-2xl sm:max-w-[600px] sm:rounded-[1.7rem] sm:p-7">
        <div className="mb-5 flex items-start justify-between"><div><p className="text-xs font-medium text-accent">ورقة صغيرة منكم</p><h2 id="letter-title" className="mt-1 text-xl font-semibold">{editing ? "تعديل الرسالة" : "رسالة جديدة"}</h2></div><button onClick={closeModal} className="focus-ring grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-surface-raised" aria-label="إغلاق"><X size={17}/></button></div>
        <form onSubmit={save} className="space-y-4">
          {!editing && <div className="grid grid-cols-2 gap-2 rounded-xl bg-background/70 p-1"><button type="button" onClick={()=>setVisibility("private")} className={`rounded-lg px-3 py-2.5 text-xs font-medium ${visibility==="private"?"bg-surface-raised text-accent-strong shadow-sm":"text-muted"}`}><LockKeyhole size={14} className="ml-1 inline"/> خاصة</button><button type="button" onClick={()=>setVisibility("shared")} className={`rounded-lg px-3 py-2.5 text-xs font-medium ${visibility==="shared"?"bg-surface-raised text-accent-strong shadow-sm":"text-muted"}`}><Share2 size={14} className="ml-1 inline"/> مشتركة</button></div>}
          <label className="block"><span className="mb-1.5 block text-xs font-medium">العنوان</span><input value={title} onChange={(event)=>setTitle(event.target.value)} required maxLength={160} placeholder="إلى وقت آخر…" className="focus-ring h-11 w-full rounded-xl border border-line bg-surface-raised px-3.5 text-sm outline-none placeholder:text-muted/60"/></label>
          <label className="block"><span className="mb-1.5 block text-xs font-medium">الرسالة</span><textarea value={content} onChange={(event)=>setContent(event.target.value)} required maxLength={12000} rows={8} placeholder="اكتب واش تحب تقول…" className="focus-ring w-full resize-y rounded-xl border border-line bg-[#fffaf1] px-4 py-3 text-sm leading-7 text-[#483b34] outline-none placeholder:text-[#aa9b8f]"/></label>
          {visibility==="shared" && <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-accent-soft/45 p-3.5 text-xs leading-5 text-muted"><input type="checkbox" checked={consent} onChange={(event)=>setConsent(event.target.checked)} className="mt-1 accent-[var(--accent)]"/><span>أوافق على إرسال طلب مشاركة. الرسالة تبقى خاصة إلى أن يوافق الحساب الآخر.</span></label>}
          {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-line pt-4"><button type="button" onClick={closeModal} disabled={saving} className="focus-ring rounded-xl px-4 py-2.5 text-xs text-muted hover:bg-surface-raised">إلغاء</button><button type="submit" disabled={saving} className="focus-ring inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50">{saving?<LoaderCircle size={14} className="animate-spin"/>:<Check size={14}/>} {editing?"حفظ التعديل":visibility==="shared"?"إرسال للموافقة":"حفظ الرسالة"}</button></div>
        </form>
      </div></div>}
    </div>
  );
}
