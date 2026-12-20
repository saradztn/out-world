import Link from "next/link";
import { BookHeart, ChevronLeft, Image as ImageIcon, MessageCircle, PenLine, Sparkles, Waves } from "lucide-react";
import { getCurrentMember } from "@/lib/auth/current-member";
import { createClient } from "@/lib/supabase/server";
import { BirthdayBanner } from "@/components/layout/birthday-banner";
import { formatDateTime } from "@/lib/utils/date";

export const dynamic = "force-dynamic";

export default async function WorldPage() {
  const member = await getCurrentMember();
  if (!member) return null;
  const supabase = await createClient();
  const [profileResult, conversationsResult, privateMemoryResult, sharedMemoryResult, galleryResult, latestMemoriesResult] = await Promise.all([
    supabase.from("profiles").select("birthday_day,birthday_month,birthday_year,profile_data").eq("user_id", member.user_id).maybeSingle(),
    supabase.from("conversations").select("id", { count: "exact", head: true }).eq("owner_id", member.user_id),
    supabase.from("memories").select("id", { count: "exact", head: true }).eq("owner_id", member.user_id),
    supabase.from("shared_memories").select("id", { count: "exact", head: true }).eq("status", "approved"),
    supabase.from("gallery_items").select("id", { count: "exact", head: true }).eq("owner_id", member.user_id),
    supabase.from("memories").select("id,title,content,category,created_at").eq("owner_id", member.user_id).order("created_at", { ascending: false }).limit(3),
  ]);

  const countsReady = !conversationsResult.error && !privateMemoryResult.error && !galleryResult.error;
  const latestMemories = latestMemoriesResult.data ?? [];
  const fullName = member.display_name;
  const profile = profileResult.data;
  const day = profile?.birthday_day ?? null;
  const month = profile?.birthday_month ?? null;

  return (
    <div className="animate-fade-up space-y-8 sm:space-y-10">
      {member.persona_id === "asia" && day && month && <BirthdayBanner day={day} month={month} name={fullName} />}

      <section className="relative overflow-hidden rounded-[2rem] border border-line bg-surface/80 px-6 py-8 shadow-sm sm:px-9 sm:py-10 lg:px-12 lg:py-12">
        <div className="absolute -left-10 -top-16 h-64 w-64 rounded-full bg-accent/10 blur-3xl" />
        <div className="absolute bottom-[-7rem] right-[36%] h-52 w-52 rounded-full bg-[#ecd3c3]/20 blur-3xl" />
        <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
          <div className="max-w-2xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-accent/15 bg-accent-soft/70 px-3 py-1.5 text-xs font-medium text-accent-strong">
              <Waves size={14} /> حياكم في عالمكم
            </div>
            <p className="text-sm text-muted">هذا المكان إلكم وبس</p>
            <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-[-.045em] sm:text-4xl lg:text-[3.2rem]">
              مكاننا الصغير،<br className="hidden sm:block" /> على <span className="text-accent">مزاجنا.</span>
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-7 text-muted sm:text-base sm:leading-8">
              صوركم، كلامكم، والحاجات اللي تحبّوا تبقى قريبة. بلا زحمة وبلا عيون غريبة.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/chat" className="focus-ring inline-flex h-12 items-center gap-2 rounded-2xl bg-accent px-5 text-sm font-semibold text-white shadow-md shadow-accent/20 transition hover:-translate-y-0.5 hover:bg-accent-strong">
                <MessageCircle size={17} /> افتحوا المحادثة <ChevronLeft size={15} />
              </Link>
              <Link href="/memories" className="focus-ring inline-flex h-12 items-center gap-2 rounded-2xl border border-line bg-surface-raised/80 px-4 text-sm font-medium transition hover:border-accent/30 hover:bg-accent-soft/45">
                <BookHeart size={17} className="text-accent" /> أضيفوا ذكرى
              </Link>
            </div>
          </div>
          <div className="relative mx-auto hidden h-[220px] w-[250px] place-items-center lg:grid">
            <div className="absolute h-48 w-48 rounded-full border border-accent/15" />
            <div className="absolute h-36 w-36 rounded-full border border-accent/15" />
            <div className="animate-float-slow absolute right-5 top-7 grid h-14 w-14 place-items-center rounded-[1.25rem] bg-[#f4e3e8] text-accent shadow-lg shadow-[#b94f6b]/10"><BookHeart size={22} /></div>
            <div className="animate-float-slow absolute bottom-5 left-2 grid h-12 w-12 place-items-center rounded-[1.1rem] bg-[#eaf0f7] text-[#6081a4] shadow-lg shadow-[#6081a4]/10" style={{ animationDelay: "1.4s" }}><ImageIcon size={20} /></div>
            <div className="animate-breathe relative grid h-28 w-28 place-items-center rounded-[2rem] bg-accent text-white shadow-[0_22px_55px_color-mix(in_srgb,var(--accent)_30%,transparent)]">
              <div className="absolute inset-2 rounded-[1.4rem] border border-white/25" />
              <span className="display-serif text-[2.6rem]">&</span>
              <Sparkles size={13} className="absolute -left-2 top-4 text-[#f9dfaa]" />
            </div>
            <span className="absolute bottom-0 right-14 text-xs tracking-[.22em] text-muted/70">RAOUF · ASIA</span>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard href="/chat" label="محادثاتنا" value={countsReady ? conversationsResult.count ?? 0 : null} icon={<MessageCircle size={18} />} tone="rose" detail="كل كلامكم بمكان واحد" />
        <StatCard href="/memories" label="ذكريات خاصة" value={countsReady ? privateMemoryResult.count ?? 0 : null} icon={<BookHeart size={18} />} tone="peach" detail="إلكم تحكموا فيها" />
        <StatCard href="/memories" label="ذكريات مشتركة" value={sharedMemoryResult.error ? null : sharedMemoryResult.count ?? 0} icon={<HeartIcon />} tone="lilac" detail="بعد موافقة الاثنين" />
        <StatCard href="/gallery" label="الصور" value={countsReady ? galleryResult.count ?? 0 : null} icon={<ImageIcon size={18} />} tone="blue" detail="ملفات خاصة وآمنة" />
      </section>

      {!countsReady && <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">ما قدرناش نجيبو كل معلومات المساحة. راجع إعداد قاعدة البيانات.</p>}

      <section className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
        <div className="soft-panel rounded-[1.7rem] p-5 sm:p-7">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium tracking-wide text-accent">قريبة من القلب</p>
              <h2 className="mt-1 text-lg font-semibold">آخر الذكريات</h2>
            </div>
            <Link href="/memories" className="focus-ring rounded-xl px-3 py-2 text-xs font-medium text-muted transition hover:bg-accent-soft hover:text-accent-strong">كل الذكريات <ChevronLeft size={14} className="mr-1 inline" /></Link>
          </div>
          {latestMemories.length ? (
            <div className="space-y-3">
              {latestMemories.map((memory) => (
                <article key={memory.id} className="flex gap-3 rounded-2xl border border-line/75 bg-surface-raised/70 p-4">
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><HeartIcon /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2"><h3 className="truncate text-sm font-semibold">{memory.title}</h3><time className="shrink-0 text-[.65rem] text-muted">{formatDateTime(memory.created_at)}</time></div>
                    <p className="mt-1 line-clamp-2 text-xs leading-6 text-muted">{memory.content}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="flex min-h-[150px] flex-col items-center justify-center rounded-2xl border border-dashed border-line px-5 text-center">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-accent-soft text-accent"><BookHeart size={19} /></span>
              <p className="mt-3 text-sm font-medium">ما زال ما كاين حتى ذكرى هنا.</p>
              <p className="mt-1 text-xs text-muted">كي تحبوا، سجّلوا أول لحظة ما تحبوش تنساوها.</p>
              <Link href="/memories" className="mt-3 text-xs font-semibold text-accent hover:underline">أضيفوا ذكرى</Link>
            </div>
          )}
        </div>

        <div className="relative overflow-hidden rounded-[1.7rem] bg-[#30282a] p-6 text-[#fbf4ef] shadow-lg sm:p-7">
          <div className="absolute -left-12 -top-12 h-40 w-40 rounded-full bg-[#c97689]/20 blur-2xl" />
          <div className="relative flex h-full flex-col">
            <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/15 bg-white/10 text-[#f0c3ce]"><PenLine size={19} /></span>
            <p className="mt-6 text-xs tracking-wide text-[#f0c3ce]">كلمة يمكن تستنى</p>
            <h2 className="mt-2 text-2xl font-medium leading-snug">اكتبوا شي<br />وتخلّوه لوقت مناسب.</h2>
            <p className="mt-3 max-w-sm text-xs leading-6 text-[#c8bec0]">رسالة صغيرة، فكرة، ولا كلام ما لقيتوا وقت تقولوه.</p>
            <Link href="/letters" className="focus-ring mt-auto flex w-fit items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm font-medium transition hover:bg-white/15">
              صفحة الرسائل <ChevronLeft size={15} />
            </Link>
          </div>
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-[.67rem] text-muted">
        <span>عالم مشترك لكل الحسابات المسجلة.</span>
        <span>آخر شيء تغيّر يتحدث تلقائياً.</span>
      </footer>
    </div>
  );
}

function StatCard({ href, label, value, icon, detail, tone }: { href: string; label: string; value: number | null; icon: React.ReactNode; detail: string; tone: string }) {
  const toneClass: Record<string, string> = {
    rose: "bg-[#f5e5e8] text-[#a64d66]",
    peach: "bg-[#f7e9dc] text-[#ab7657]",
    lilac: "bg-[#eee8f7] text-[#80669e]",
    blue: "bg-[#e6edf4] text-[#6181a2]",
  };
  return (
    <Link href={href} className="soft-panel group rounded-[1.5rem] p-5 transition hover:-translate-y-1 hover:shadow-lg sm:p-5.5">
      <div className="flex items-center justify-between">
        <span className={`grid h-10 w-10 place-items-center rounded-[1.05rem] ${toneClass[tone]}`}>{icon}</span>
        <ChevronLeft size={15} className="text-muted/50 transition group-hover:-translate-x-1 group-hover:text-accent" />
      </div>
      <div className="mt-4 flex items-end justify-between gap-2">
        <div><p className="text-xs text-muted">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value === null ? "—" : value}</p></div>
        <span className="mb-1 text-[.67rem] text-muted">{detail}</span>
      </div>
    </Link>
  );
}

function HeartIcon() {
  return <span className="text-[1rem] leading-none">♥</span>;
}
