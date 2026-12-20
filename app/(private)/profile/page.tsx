import Link from "next/link";
import { ArrowLeft, CalendarDays, MapPin, Pencil, UserRound } from "lucide-react";
import { getCurrentMember } from "@/lib/auth/current-member";
import { createClient } from "@/lib/supabase/server";
import { formatBirthday } from "@/lib/utils/profile";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const member = await getCurrentMember();
  if (!member) return null;
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("birthday_day,birthday_month,birthday_year,location_label,profile_data").eq("user_id", member.user_id).maybeSingle();
  const profileData = (profile?.profile_data ?? {}) as Record<string, unknown>;
  const age = typeof profileData.age === "number" ? profileData.age : null;
  const expressions = Array.isArray(profileData.special_expressions) ? profileData.special_expressions.filter((item): item is string => typeof item === "string") : [];
  const friends = Array.isArray(profileData.friends) ? profileData.friends.flatMap((item) => item && typeof item === "object" && typeof (item as Record<string, unknown>).name === "string" ? [(item as Record<string, unknown>).name as string] : []) : [];

  return (
    <div className="animate-fade-up mx-auto w-full max-w-[900px] space-y-7">
      <header><p className="text-xs font-medium tracking-[.12em] text-accent">صفحة خاصة بصاحب الحساب</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[2.4rem]">ملفي الشخصي</h1><p className="mt-2 text-sm leading-7 text-muted">المعلومات هنا ما يشوفها غير صاحب هذا الحساب.</p></header>
      <section className="relative overflow-hidden rounded-[2rem] border border-line bg-surface/85 p-6 shadow-sm sm:p-9">
        <div className="absolute -left-12 -top-14 h-52 w-52 rounded-full bg-accent/10 blur-3xl" />
        <div className="relative flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <span className={`grid h-20 w-20 shrink-0 place-items-center rounded-[1.8rem] text-2xl font-semibold ${member.persona_id === "raouf" ? "bg-[#e5ecf5] text-[#527095]" : "bg-[#f4e3e9] text-[#995d71]"}`}><UserRound size={29} strokeWidth={1.5}/></span>
          <div className="min-w-0 flex-1"><span className="rounded-full border border-accent/15 bg-accent-soft/70 px-2.5 py-1 text-[.65rem] font-medium text-accent-strong">حساب خاص · {member.persona_id === "raouf" ? "رؤوف" : member.persona_id === "asia" ? "آسيا" : "عضو"}</span><h2 className="mt-3 text-2xl font-semibold">{member.display_name}</h2>{age !== null && <p className="mt-1 text-sm text-muted">{age} سنة</p>}</div>
          <Link href="/settings#profile" className="focus-ring inline-flex items-center gap-2 rounded-xl border border-line bg-surface-raised px-3.5 py-2.5 text-xs font-semibold transition hover:border-accent/30 hover:text-accent"><Pencil size={14}/> تعديل الملف</Link>
        </div>
        <div className="relative mt-7 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
          <InfoRow icon={<CalendarDays size={17}/>} label="عيد الميلاد" value={formatBirthday(profile?.birthday_day ?? null, profile?.birthday_month ?? null, profile?.birthday_year ?? null)} />
          <InfoRow icon={<MapPin size={17}/>} label="المكان" value={profile?.location_label || "ما زال ما تحددش"} />
        </div>
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="soft-panel rounded-[1.5rem] p-5 sm:p-6"><p className="text-xs font-medium text-accent">طريقتك بالكلام</p><h2 className="mt-1 text-base font-semibold">تعبيرات مميزة</h2>{expressions.length ? <div className="mt-4 flex flex-wrap gap-2">{expressions.map((item)=><span key={item} className="rounded-full bg-accent-soft px-3 py-1.5 text-xs text-accent-strong">{item}</span>)}</div> : <p className="mt-3 text-xs text-muted">ما كاينش تعبيرات مضافة.</p>}</section>
        {friends.length > 0 && <section className="soft-panel rounded-[1.5rem] p-5 sm:p-6"><p className="text-xs font-medium text-accent">معلومات شخصية</p><h2 className="mt-1 text-base font-semibold">أسماء محفوظة في ملفك</h2><div className="mt-4 flex flex-wrap gap-2">{friends.map((item)=><span key={item} className="rounded-full border border-line bg-surface-raised px-3 py-1.5 text-xs text-muted">{item}</span>)}</div><p className="mt-3 text-[.66rem] leading-5 text-muted">ما تتشاركش هذي المعلومات مع الحساب الآخر تلقائياً.</p></section>}
      </div>
      <div className="flex items-center justify-between border-t border-line pt-4 text-xs text-muted"><span>تفاصيلك تبقى لحسابك فقط.</span><Link href="/settings" className="inline-flex items-center gap-1 font-medium hover:text-accent">الإعدادات <ArrowLeft size={14}/></Link></div>
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return <div className="flex items-center gap-3 rounded-xl bg-background/65 px-4 py-3.5"><span className="text-accent">{icon}</span><div><p className="text-[.66rem] text-muted">{label}</p><p className="mt-1 text-sm font-medium">{value}</p></div></div>;
}
