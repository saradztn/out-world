"use client";

/* eslint-disable @next/next/no-img-element -- private Supabase signed URLs are intentionally rendered without a public image optimizer. */
import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, Images, LoaderCircle, LockKeyhole, Plus, Trash2, Upload, X } from "lucide-react";
import type { GalleryItem } from "@/types/app";
import { formatDateTime } from "@/lib/utils/date";

export function GalleryClient() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState<GalleryItem | null>(null);
  const [activeAlbum, setActiveAlbum] = useState("الكل");
  const [file, setFile] = useState<File | null>(null);
  const [description, setDescription] = useState("");
  const [album, setAlbum] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/gallery", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "ما قدرناش نجيبو الصور.");
        if (active) setItems(data.items ?? []);
      })
      .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "ما قدرناش نجيبو الصور."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const albums = useMemo(() => ["الكل", ...Array.from(new Set(items.map((item) => item.album)))], [items]);
  const visibleItems = activeAlbum === "الكل" ? items : items.filter((item) => item.album === activeAlbum);

  function resetForm() { setFile(null); setDescription(""); setAlbum(""); setError(""); if (fileRef.current) fileRef.current.value = ""; }
  function closeModal() { if (!uploading) { setModalOpen(false); resetForm(); } }

  async function upload(event: React.FormEvent) {
    event.preventDefault();
    if (!file) { setError("اختار صورة قبل."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("حجم الصورة لازم يكون أقل من 10 ميغابايت."); return; }
    setUploading(true); setError("");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("description", description);
      form.set("album", album || "بدون ألبوم");
      const response = await fetch("/api/gallery", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نرفعوا الصورة.");
      setItems((current) => [data.item as GalleryItem, ...current]);
      setModalOpen(false); resetForm();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ما قدرناش نرفعوا الصورة.");
    } finally { setUploading(false); }
  }

  async function remove(item: GalleryItem) {
    if (!window.confirm("تمسح الصورة من المعرض؟")) return;
    const response = await fetch(`/api/gallery/${item.id}`, { method: "DELETE" });
    if (!response.ok) { setError("ما قدرناش نمسحوا الصورة."); return; }
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    if (selected?.id === item.id) setSelected(null);
  }

  return (
    <div className="animate-fade-up space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium tracking-[.12em] text-accent">تفاصيل حلوة على مهل</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[2.4rem]">صورنا</h1>
          <p className="mt-2 max-w-xl text-sm leading-7 text-muted">ألبوم خاص، وصور ما يفتحهم غير صاحب الحساب. ما كاين حتى ملف عام.</p>
        </div>
        <button onClick={() => { setError(""); setModalOpen(true); }} className="focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-accent-strong"><ImagePlus size={17} /> رفع صورة</button>
      </header>

      <div className="soft-panel flex flex-col gap-3 rounded-[1.5rem] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent"><Images size={18} /></span><div><p className="text-sm font-semibold">{items.length} {items.length === 1 ? "صورة" : "صور"}</p><p className="mt-1 text-[.68rem] text-muted">تظهر الروابط الموقعة لمدة قصيرة فقط.</p></div></div>
        <div className="flex max-w-full gap-1 overflow-x-auto no-scrollbar rounded-xl bg-background/65 p-1">
          {albums.map((value) => <button key={value} onClick={() => setActiveAlbum(value)} className={`focus-ring shrink-0 rounded-lg px-3 py-2 text-xs transition ${activeAlbum === value ? "bg-surface-raised font-semibold text-accent-strong shadow-sm" : "text-muted hover:text-ink"}`}>{value}</button>)}
        </div>
      </div>
      {error && !modalOpen && <p role="status" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{[1,2,3,4,5,6].map((item) => <div key={item} className="aspect-[4/5] animate-pulse rounded-[1.4rem] bg-accent-soft/45" />)}</div>
      ) : visibleItems.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
          {visibleItems.map((item, index) => <article key={item.id} className={`group relative overflow-hidden rounded-[1.3rem] border border-line bg-surface shadow-sm ${index % 5 === 1 ? "sm:translate-y-5" : ""}`}>
            <button onClick={() => setSelected(item)} className="focus-ring relative block aspect-[4/5] w-full overflow-hidden bg-accent-soft/35 text-right">
              {item.signed_url ? <img src={item.signed_url} alt={item.description || "صورة محفوظة في المعرض الخاص"} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" /> : <span className="flex h-full flex-col items-center justify-center gap-2 text-xs text-muted"><Images size={24} /> تعذر تحميل الصورة</span>}
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent px-3 pb-3 pt-12 text-white">
                <span className="block truncate text-xs font-medium">{item.description || item.album}</span>
                <span className="mt-1 block text-[.62rem] text-white/75">{formatDateTime(item.created_at)}</span>
              </span>
            </button>
            <button onClick={() => void remove(item)} aria-label="حذف الصورة" className="focus-ring absolute left-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/35 text-white opacity-100 backdrop-blur transition hover:bg-rose-600 sm:opacity-0 sm:group-hover:opacity-100"><Trash2 size={14} /></button>
          </article>)}
        </div>
      ) : (
        <div className="soft-panel flex min-h-[320px] flex-col items-center justify-center rounded-[1.7rem] px-5 py-10 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-[1.3rem] bg-accent-soft text-accent"><Images size={23} /></span>
          <h2 className="mt-4 text-lg font-semibold">مازال ما كاين حتى صورة.</h2>
          <p className="mt-2 max-w-sm text-xs leading-6 text-muted">أول صورة تختاروها تقدر تفتح باب ذكرى كاملة.</p>
          <button onClick={() => setModalOpen(true)} className="focus-ring mt-4 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white"><Plus size={15} /> أضيفوا أول صورة</button>
        </div>
      )}

      {modalOpen && <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#201719]/35 p-0 backdrop-blur-sm sm:items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
        <div role="dialog" aria-modal="true" aria-labelledby="gallery-title" className="glass-panel max-h-[92svh] w-full overflow-y-auto rounded-t-[1.7rem] p-5 shadow-2xl sm:max-w-[520px] sm:rounded-[1.7rem] sm:p-7">
          <div className="mb-5 flex items-start justify-between"><div><p className="text-xs font-medium text-accent">صورة تظلّ عندكم</p><h2 id="gallery-title" className="mt-1 text-xl font-semibold">رفع صورة</h2></div><button onClick={closeModal} className="focus-ring grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-surface-raised" aria-label="إغلاق"><X size={17} /></button></div>
          <form onSubmit={upload} className="space-y-4">
            <label className="flex min-h-[145px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-accent/30 bg-accent-soft/25 px-4 py-5 text-center transition hover:bg-accent-soft/45">
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="sr-only" />
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-surface-raised text-accent"><Upload size={19} /></span>
              <span className="mt-3 text-sm font-medium">{file?.name ?? "اختار صورة من جهازك"}</span>
              <span className="mt-1 text-[.68rem] text-muted">JPG، PNG، WebP أو GIF · لحد 10 MB</span>
            </label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium">اسم الألبوم</span><input value={album} onChange={(event) => setAlbum(event.target.value)} maxLength={80} placeholder="مثلاً: أيام الصيف" className="focus-ring h-11 w-full rounded-xl border border-line bg-surface-raised px-3.5 text-sm outline-none placeholder:text-muted/60" /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-medium">كلمة على الصورة <span className="font-normal text-muted">(اختياري)</span></span><input value={description} onChange={(event) => setDescription(event.target.value)} maxLength={600} placeholder="شنو اللي تحبوا تتفكروه؟" className="focus-ring h-11 w-full rounded-xl border border-line bg-surface-raised px-3.5 text-sm outline-none placeholder:text-muted/60" /></label>
            <div className="flex items-start gap-2 rounded-xl bg-background/70 px-3.5 py-3 text-[.68rem] leading-5 text-muted"><LockKeyhole size={14} className="mt-0.5 shrink-0 text-accent" /> الصور تترفع لتخزين خاص، وروابط العرض مؤقتة.</div>
            {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-line pt-4"><button type="button" onClick={closeModal} disabled={uploading} className="focus-ring rounded-xl px-4 py-2.5 text-xs text-muted hover:bg-surface-raised">إلغاء</button><button type="submit" disabled={uploading || !file} className="focus-ring inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white hover:bg-accent-strong disabled:opacity-50">{uploading ? <LoaderCircle size={14} className="animate-spin" /> : <Upload size={14} />}رفع الصورة</button></div>
          </form>
        </div>
      </div>}

      {selected && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#120d10]/85 p-3 backdrop-blur-md sm:p-7" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
        <div className="relative flex max-h-[92svh] w-full max-w-5xl flex-col overflow-hidden rounded-[1.5rem] bg-[#171416] shadow-2xl sm:flex-row">
          <button onClick={() => setSelected(null)} className="focus-ring absolute left-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-black/40 text-white backdrop-blur" aria-label="إغلاق الصورة"><X size={17} /></button>
          <div className="flex min-h-[45vh] flex-1 items-center justify-center bg-black/30 sm:min-h-0"><img src={selected.signed_url} alt={selected.description || "صورة محفوظة في المعرض الخاص"} className="max-h-[74svh] max-w-full object-contain sm:max-h-[86svh]" /></div>
          <aside className="flex shrink-0 flex-col justify-between bg-[#211d20] p-5 text-white sm:w-[260px] sm:p-6">
            <div><p className="text-xs text-white/50">{selected.album}</p><h2 className="mt-3 text-lg font-medium">{selected.description || "لحظة محفوظة"}</h2><p className="mt-2 text-xs text-white/50">{formatDateTime(selected.created_at)}</p></div>
            <p className="mt-6 flex items-center gap-2 text-[.68rem] text-white/55"><LockKeyhole size={13} /> ألبوم خاص</p>
          </aside>
        </div>
      </div>}
    </div>
  );
}
