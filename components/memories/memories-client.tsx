"use client";

import { useEffect, useMemo, useState } from "react";
import { BookHeart, Check, Clock3, Heart, LoaderCircle, LockKeyhole, Pencil, Plus, Search, Share2, Trash2, X } from "lucide-react";
import type { Member, Memory } from "@/types/app";
import { formatDateTime } from "@/lib/utils/date";

const categories = [
  { id: "general", label: "عامّة" },
  { id: "moment", label: "لحظة" },
  { id: "event", label: "مناسبة" },
  { id: "interest", label: "اهتمام" },
  { id: "people", label: "ناس" },
  { id: "preference", label: "تفضيل" },
];

type Filter = "all" | "private" | "shared";

export function MemoriesClient({ member }: { member: Member }) {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Memory | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"private" | "shared">("private");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("general");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/memories", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نجيبو الذكريات.");
      setMemories(data.memories ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ما قدرناش نجيبو الذكريات.");
    } finally { setLoading(false); }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/memories", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "ما قدرناش نجيبو الذكريات.");
        if (active) setMemories(data.memories ?? []);
      })
      .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "ما قدرناش نجيبو الذكريات."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const visible = useMemo(() => memories.filter((memory) => {
    if (filter !== "all" && memory.scope !== filter) return false;
    const text = `${memory.title} ${memory.content} ${memory.category}`.toLocaleLowerCase("ar");
    return !query.trim() || text.includes(query.trim().toLocaleLowerCase("ar"));
  }).sort((a, b) => b.created_at.localeCompare(a.created_at)), [memories, filter, query]);

  function openCreate() {
    setEditing(null); setScope("private"); setTitle(""); setContent(""); setCategory("general"); setConsent(false); setError(""); setModalOpen(true);
  }
  function openEdit(memory: Memory) {
    setEditing(memory); setScope(memory.scope); setTitle(memory.title); setContent(memory.content); setCategory(memory.category ?? "general"); setConsent(false); setError(""); setModalOpen(true);
  }
  function closeModal() { if (!saving) setModalOpen(false); }

  async function saveMemory(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (scope === "shared" && !editing && !consent) { setError("أكد موافقتك قبل ما تبعث طلب المشاركة."); return; }
    setSaving(true);
    try {
      const response = await fetch(editing ? `/api/memories/${editing.id}` : "/api/memories", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing
          ? { scope: editing.scope, title, content, ...(editing.scope === "private" ? { category } : {}) }
          : { scope, title, content, category, ...(scope === "shared" ? { consent } : {}) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نحفظو الذكرى.");
      setModalOpen(false);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ما قدرناش نحفظو الذكرى.");
    } finally { setSaving(false); }
  }

  async function toggleUse(memory: Memory) {
    const enabled = memory.scope === "private" ? !memory.enabled : (memory.disabled_by ?? []).includes(member.user_id);
    const response = await fetch(`/api/memories/${memory.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: memory.scope, enabled }),
    });
    if (!response.ok) { setError("ما قدرناش نبدلوا استعمال الذكرى."); return; }
    await load();
  }

  async function approve(memory: Memory) {
    const response = await fetch(`/api/memories/${memory.id}/approve`, { method: "POST" });
    if (!response.ok) { setError("ما قدرناش نسجلو الموافقة."); return; }
    await load();
  }

  async function remove(memory: Memory) {
    if (!window.confirm(`تمسح «${memory.title}»؟`)) return;
    const response = await fetch(`/api/memories/${memory.id}`, { method: "DELETE" });
    if (!response.ok) { setError("ما قدرناش نمسحوا الذكرى."); return; }
    setMemories((current) => current.filter((item) => item.id !== memory.id));
  }

  return (
    <div className="animate-fade-up space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium tracking-[.12em] text-accent">لحظات تبقى قريبة</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[2.4rem]">ذكرياتنا</h1>
          <p className="mt-2 max-w-xl text-sm leading-7 text-muted">احفظوا الحاجات اللي تهمكم. الذكرى الخاصة ما يشوفها غير صاحبها، والمشتركة تستنى موافقة الطرفين.</p>
        </div>
        <button onClick={openCreate} className="focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-strong"><Plus size={17} /> ذكرى جديدة</button>
      </header>

      <div className="soft-panel rounded-[1.5rem] p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <label className="relative block flex-1 md:max-w-[380px]">
            <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="فتّش في الذكريات…" className="focus-ring h-11 w-full rounded-xl border border-line bg-background/60 pr-10 pl-3 text-sm outline-none placeholder:text-muted/70" />
          </label>
          <div className="flex gap-1 rounded-xl bg-background/65 p-1">
            {([{ id: "all", label: "كلّها" }, { id: "private", label: "خاصة" }, { id: "shared", label: "مشتركة" }] as const).map((item) => (
              <button key={item.id} onClick={() => setFilter(item.id)} className={`focus-ring rounded-lg px-3.5 py-2 text-xs transition ${filter === item.id ? "bg-surface-raised font-semibold text-accent-strong shadow-sm" : "text-muted hover:text-ink"}`}>{item.label}</button>
            ))}
          </div>
        </div>
        <div className="mt-3 flex items-start gap-2 text-[.68rem] leading-5 text-muted"><LockKeyhole size={14} className="mt-0.5 shrink-0 text-accent" /> ما تضيفوش معلومات تخص ناس آخرين إلا إذا كانت المشاركة مأذون بها.</div>
      </div>

      {error && !modalOpen && <p role="status" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[1,2,3].map((i) => <div key={i} className="h-48 animate-pulse rounded-[1.5rem] bg-accent-soft/50" />)}</div>
      ) : visible.length ? (
        <div className="relative grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div className="pointer-events-none absolute bottom-0 right-5 top-0 hidden w-px bg-line xl:block" />
          {visible.map((memory, index) => {
            const isOwn = memory.scope === "private" || memory.created_by === member.user_id;
            const approved = memory.scope === "shared" && memory.status === "approved";
            const disabled = memory.scope === "shared" ? (memory.disabled_by ?? []).includes(member.user_id) : memory.enabled === false;
            const canEdit = memory.scope === "private" || (memory.scope === "shared" && memory.status === "pending" && isOwn);
            return (
              <article key={`${memory.scope}-${memory.id}`} className="soft-panel group relative overflow-hidden rounded-[1.5rem] p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="absolute -left-8 -top-10 h-24 w-24 rounded-full bg-accent/5 blur-2xl" />
                <div className="relative flex items-start justify-between gap-3">
                  <span className={`grid h-10 w-10 place-items-center rounded-[1.05rem] ${memory.scope === "private" ? "bg-accent-soft text-accent" : "bg-[#eee8f7] text-[#80669e]"}`}>
                    {memory.scope === "private" ? <BookHeart size={18} /> : <Share2 size={17} />}
                  </span>
                  <div className="flex items-center gap-1">
                    {canEdit && <button onClick={() => openEdit(memory)} title="تعديل" className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-accent-soft hover:text-accent"><Pencil size={14} /></button>}
                    {isOwn && <button onClick={() => void remove(memory)} title="حذف" className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-rose-50 hover:text-rose-700"><Trash2 size={14} /></button>}
                  </div>
                </div>
                <div className="relative mt-4 flex items-center gap-2">
                  <span className="text-[.65rem] text-muted">{memory.scope === "private" ? categories.find((item) => item.id === memory.category)?.label ?? "خاصة" : "مشتركة"}</span>
                  <span className="h-1 w-1 rounded-full bg-muted/50" />
                  <time className="text-[.65rem] text-muted">{formatDateTime(memory.created_at)}</time>
                </div>
                <h2 className="relative mt-2 text-base font-semibold">{memory.title}</h2>
                <p className="relative mt-2 min-h-[48px] whitespace-pre-wrap text-xs leading-6 text-muted">{memory.content}</p>

                {memory.scope === "shared" && memory.status === "pending" && (
                  <div className="relative mt-4 flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/75 px-3 py-2.5">
                    <span className="flex items-center gap-1.5 text-[.68rem] text-amber-900"><Clock3 size={14} /> {isOwn ? "تستنى موافقة الطرف الآخر" : "طلب مشاركة جديد"}</span>
                    {!isOwn && <button onClick={() => void approve(memory)} className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[.68rem] font-semibold text-amber-900 shadow-sm hover:bg-amber-100"><Check size={13} /> أوافق</button>}
                  </div>
                )}
                {approved && <div className="relative mt-4 flex items-center justify-between border-t border-line pt-3">
                  <span className="flex items-center gap-1.5 text-[.68rem] text-[#6c8d74]"><Heart size={13} /> موافق عليها من الاثنين</span>
                  <button onClick={() => void toggleUse(memory)} className={`focus-ring rounded-full px-2.5 py-1 text-[.64rem] font-medium ${disabled ? "bg-background text-muted" : "bg-accent-soft text-accent-strong"}`}>{disabled ? "موقوفة عندك" : "تُستخدم في المحادثة"}</button>
                </div>}
                {memory.scope === "private" && <div className="relative mt-4 flex items-center justify-between border-t border-line pt-3">
                  <span className="flex items-center gap-1.5 text-[.68rem] text-muted"><LockKeyhole size={13} /> خاصة بحسابك</span>
                  <button onClick={() => void toggleUse(memory)} className={`focus-ring rounded-full px-2.5 py-1 text-[.64rem] font-medium ${disabled ? "bg-background text-muted" : "bg-accent-soft text-accent-strong"}`}>{disabled ? "ما تُستخدمش" : "تُستخدم في المحادثة"}</button>
                </div>}
                <span className="sr-only">ذكرى رقم {index + 1}</span>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="soft-panel flex min-h-[280px] flex-col items-center justify-center rounded-[1.7rem] px-5 py-10 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-[1.3rem] bg-accent-soft text-accent"><BookHeart size={23} /></span>
          <h2 className="mt-4 text-lg font-semibold">{query ? "ما لقينا حتى نتيجة" : "ما زال ما كاين حتى ذكرى هنا."}</h2>
          <p className="mt-2 max-w-sm text-xs leading-6 text-muted">{query ? "جرّب كلمة أخرى." : "أول ذكرى ممكن تكون لحظة صغيرة ما تحبوش تنساوها."}</p>
          {!query && <button onClick={openCreate} className="focus-ring mt-4 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white"><Plus size={15} /> أضيفوا أول ذكرى</button>}
        </div>
      )}

      {modalOpen && <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#201719]/35 p-0 backdrop-blur-sm sm:items-center sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
        <div role="dialog" aria-modal="true" aria-labelledby="memory-title" className="glass-panel max-h-[92svh] w-full overflow-y-auto rounded-t-[1.7rem] p-5 shadow-2xl sm:max-w-[560px] sm:rounded-[1.7rem] sm:p-7">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div><p className="text-xs font-medium text-accent">تفاصيل تبقى عندكم</p><h2 id="memory-title" className="mt-1 text-xl font-semibold">{editing ? "تعديل الذكرى" : "ذكرى جديدة"}</h2></div>
            <button onClick={closeModal} className="focus-ring grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-surface-raised" aria-label="إغلاق"><X size={17} /></button>
          </div>
          <form onSubmit={saveMemory} className="space-y-4">
            {!editing && <div className="grid grid-cols-2 gap-2 rounded-xl bg-background/70 p-1">
              <button type="button" onClick={() => setScope("private")} className={`rounded-lg px-3 py-2.5 text-xs font-medium ${scope === "private" ? "bg-surface-raised text-accent-strong shadow-sm" : "text-muted"}`}><LockKeyhole size={14} className="ml-1 inline" /> خاصة</button>
              <button type="button" onClick={() => setScope("shared")} className={`rounded-lg px-3 py-2.5 text-xs font-medium ${scope === "shared" ? "bg-surface-raised text-accent-strong shadow-sm" : "text-muted"}`}><Share2 size={14} className="ml-1 inline" /> مشتركة</button>
            </div>}
            <label className="block"><span className="mb-1.5 block text-xs font-medium">العنوان</span><input required maxLength={140} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="مثلاً: نهار ما ننساه" className="focus-ring h-11 w-full rounded-xl border border-line bg-surface-raised px-3.5 text-sm outline-none placeholder:text-muted/60" /></label>
            {scope === "private" && <label className="block"><span className="mb-1.5 block text-xs font-medium">التصنيف</span><select value={category} onChange={(event) => setCategory(event.target.value)} className="focus-ring h-11 w-full rounded-xl border border-line bg-surface-raised px-3.5 text-sm outline-none">{categories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
            <label className="block"><span className="mb-1.5 block text-xs font-medium">الحكاية</span><textarea required maxLength={4000} rows={5} value={content} onChange={(event) => setContent(event.target.value)} placeholder="اكتبوا اللي تحبوا تبقى فاكرينه…" className="focus-ring w-full resize-y rounded-xl border border-line bg-surface-raised px-3.5 py-3 text-sm leading-6 outline-none placeholder:text-muted/60" /></label>
            {scope === "shared" && !editing && <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-accent-soft/45 p-3.5 text-xs leading-5 text-muted"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 accent-[var(--accent)]" /><span>أوافق على إرسالها كطلب للذاكرة المشتركة. ما راح يستعملها الذكاء الاصطناعي إلا بعد ما يوافق الطرف الثاني.</span></label>}
            {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button type="button" onClick={closeModal} disabled={saving} className="focus-ring rounded-xl px-4 py-2.5 text-xs text-muted hover:bg-surface-raised">إلغاء</button>
              <button type="submit" disabled={saving} className="focus-ring inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50">{saving ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}{editing ? "حفظ التعديل" : scope === "shared" ? "إرسال للموافقة" : "حفظ الذكرى"}</button>
            </div>
          </form>
        </div>
      </div>}
    </div>
  );
}
