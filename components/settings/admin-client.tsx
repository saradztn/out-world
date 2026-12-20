"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowLeft, Check, CircleHelp, Heart, LoaderCircle, RefreshCw, Server, ShieldCheck } from "lucide-react";

type ProviderStatus = { priority: number; slot: string; provider: "groq" | "gemini"; model: string | null; configured: boolean };
type Usage = { last30Days: number; byProvider: Array<{ provider: string; attempts: number; success: number; partial: number; failed: number; averageLatencyMs: number | null }>; statsAvailable: boolean };

export function AdminClient() {
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [privateBucketsConfigured, setPrivateBucketsConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/status", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نجيبو حالة النظام.");
      setProviders(data.providers ?? []); setUsage(data.usage ?? null); setPrivateBucketsConfigured(data.storage?.privateBucketsConfigured ?? null);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "ما قدرناش نجيبو حالة النظام."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    fetch("/api/admin/status", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "ما قدرناش نجيبو حالة النظام.");
        if (!active) return;
        setProviders(data.providers ?? []);
        setUsage(data.usage ?? null);
        setPrivateBucketsConfigured(data.storage?.privateBucketsConfigured ?? null);
      })
      .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "ما قدرناش نجيبو حالة النظام."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div className="animate-fade-up space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-medium tracking-[.12em] text-accent">إعدادات داخلية</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[2.4rem]">مساحة المالكين</h1><p className="mt-2 max-w-xl text-sm leading-7 text-muted">حالة الربط والاستخدام. مفاتيح API ما تظهرش هنا ولا تخرج للمتصفح.</p></div>
        <button onClick={() => void load()} disabled={loading} className="focus-ring inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface-raised px-3.5 text-xs font-semibold text-muted transition hover:text-accent disabled:opacity-60">{loading?<LoaderCircle size={14} className="animate-spin"/>:<RefreshCw size={14}/>}تحديث</button>
      </header>

      {error && <p role="status" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

      <section className="grid gap-4 sm:grid-cols-3">
        <MetricCard icon={<Activity size={17}/>} label="المحاولات · 30 يوم" value={usage ? String(usage.last30Days) : "—"} />
        <MetricCard icon={<Check size={17}/>} label="استجابة كاملة" value={usage ? String(usage.byProvider.reduce((sum, item) => sum + item.success, 0)) : "—"} />
        <MetricCard icon={<Server size={17}/>} label="مزودات مهيأة" value={loading ? "…" : String(providers.filter((item) => item.configured).length)} />
      </section>

      <section className="soft-panel rounded-[1.5rem] p-5 sm:p-7">
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-accent">ترتيب المحاولة الافتراضي</p><h2 className="mt-1 text-lg font-semibold">مسار الرد الاحتياطي</h2><p className="mt-1 text-xs leading-6 text-muted">ننتقل للمفتاح التالي عند عطل قابل لإعادة المحاولة. ما نعاودوش بعد ما يبدأ الرد يوصل.</p></div><span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent"><Activity size={18}/></span></div>
        <div className="mt-5 space-y-2">
          {loading ? [1,2,3,4,5].map((item)=><div key={item} className="h-[58px] animate-pulse rounded-xl bg-accent-soft/35"/>) : providers.map((provider)=><div key={provider.slot} className="flex items-center gap-3 rounded-xl border border-line bg-surface-raised/60 px-3.5 py-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-background text-xs font-semibold text-muted">{provider.priority}</span>
            <span className="min-w-0 flex-1"><span className="block text-xs font-semibold">{provider.provider === "groq" ? "Groq" : "Gemini"} <span className="font-normal text-muted">· المفتاح {provider.slot.slice(-1)}</span></span><span className="mt-1 block truncate font-mono text-[.63rem] text-muted" dir="ltr">{provider.model ?? "ما كاينش model مضبوط"}</span></span>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[.63rem] font-medium ${provider.configured ? "bg-[#e8f1e8] text-[#56765b]" : "bg-background text-muted"}`}>{provider.configured ? "مهيأ" : "غير مهيأ"}</span>
          </div>)}
        </div>
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-background/55 p-3 text-[.67rem] leading-5 text-muted"><CircleHelp size={14} className="mt-0.5 shrink-0 text-accent"/><span>الحالة تعني أن اسم النموذج والمفتاح موجودين في بيئة الخادم؛ ماشي فحص حي للمزوّد. بدّل النماذج والمفاتيح في إعدادات Secrets للاستضافة، مش من المتصفح.</span></div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="soft-panel rounded-[1.5rem] p-5 sm:p-6">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent"><Heart size={18}/></span><div><h2 className="text-sm font-semibold">شخصية المحادثة</h2><p className="mt-1 text-[.67rem] text-muted">آسيا دائماً · محاكاة اصطناعية</p></div></div>
          <p className="mt-4 text-xs leading-6 text-muted">السياق يتبدّل حسب الحساب الحالي. الذكريات الخاصة ما تتشاركش، والمشتركة ما تدخلش إلا بعد الموافقة.</p>
          <Link href="/settings#writing" className="focus-ring mt-4 inline-flex items-center gap-2 rounded-xl border border-line bg-surface-raised px-3.5 py-2.5 text-xs font-semibold hover:border-accent/30 hover:text-accent">إعداد أمثلة الأسلوب <ArrowLeft size={14}/></Link>
        </div>
        <div className="soft-panel rounded-[1.5rem] p-5 sm:p-6">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#e7f0e8] text-[#6d9375]"><ShieldCheck size={18}/></span><div><h2 className="text-sm font-semibold">حالة الوصول</h2><p className="mt-1 text-[.67rem] text-muted">البيانات والصور خاصة افتراضياً</p></div></div>
          <ul className="mt-4 space-y-2 text-xs leading-6 text-muted"><li>• حسابان فقط مربوطان في جدول الأعضاء.</li><li>• الجداول وسياسات التخزين محمية بـ RLS.</li><li>• التخزين الخاص: {privateBucketsConfigured === null ? "لم يتم التحقق" : privateBucketsConfigured ? "مهيأ" : "ناقص أو غير خاص"}.</li><li>• صور المعرض تستخدم Signed URLs مؤقتة.</li></ul>
          {usage && !usage.statsAvailable && <p className="mt-3 text-[.65rem] leading-5 text-muted">الإحصاءات هنا تخص حسابك الحالي؛ لتجميع الإحصاءات الإدارية أضف مفتاح الخادم في الاستضافة.</p>}
        </div>
      </section>

      <div className="flex items-center justify-between border-t border-line pt-4 text-[.67rem] text-muted"><span>ما يظهر حتى مفتاح ولا كلمة سر في هذي الصفحة.</span><Link href="/settings" className="hover:text-accent">رجوع للإعدادات</Link></div>
    </div>
  );
}

function MetricCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return <div className="soft-panel rounded-[1.3rem] p-4.5"><div className="flex items-center gap-2 text-muted">{icon}<span className="text-[.68rem]">{label}</span></div><p className="mt-3 text-2xl font-semibold tabular-nums">{value}</p></div>;
}
