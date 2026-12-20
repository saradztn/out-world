"use client";

import { useEffect, useState } from "react";
import { Cake, Sparkles } from "lucide-react";

export function BirthdayBanner({ day, month, name }: { day: number; month: number; name: string }) {
  const [isToday, setIsToday] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const now = new Date();
      setIsToday(now.getDate() === day && now.getMonth() + 1 === month);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [day, month]);
  if (!isToday) return null;
  return (
    <div className="animate-fade-up relative flex items-center gap-4 overflow-hidden rounded-[1.6rem] border border-[#e8c99c]/70 bg-[#fff4df] px-5 py-4 text-[#674d2f] shadow-sm sm:px-6">
      <div className="absolute -left-4 -top-10 h-28 w-28 rounded-full bg-[#f3d99d]/50 blur-2xl" />
      <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/70 text-[#c98f47]"><Cake size={22} /></span>
      <div className="relative min-w-0 flex-1">
        <p className="text-sm font-semibold">اليوم نهار آسيا ✨</p>
        <p className="mt-1 text-xs leading-5 text-[#806b4c]">كل عام وهي بخير، يا رب يكون يومها خفيف وحلو كيما تحب.</p>
      </div>
      <Sparkles size={17} className="relative hidden shrink-0 text-[#c98f47] sm:block" />
      <span className="sr-only">عيد ميلاد {name}</span>
    </div>
  );
}
