"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Aperture, BookHeart, ChevronDown, Heart, Home, Image as ImageIcon,
  LogOut, MessageCircle, Settings2, Shield, SunMoon, UserRound,
} from "lucide-react";
import type { Member, UserPreferences } from "@/types/app";
import { ThemeProvider } from "@/components/ui/theme-provider";

const navItems = [
  { href: "/world", label: "عالمنا", icon: Home },
  { href: "/chat", label: "محادثاتنا", icon: MessageCircle },
  { href: "/memories", label: "ذكرياتنا", icon: BookHeart },
  { href: "/gallery", label: "الصور", icon: ImageIcon },
  { href: "/letters", label: "الرسائل", icon: Aperture },
];

export function AppShell({
  member,
  initialPreferences,
  children,
}: {
  member: Member;
  initialPreferences: UserPreferences;
  children: React.ReactNode;
}) {
  return (
    <ThemeProvider initialPreferences={initialPreferences}>
      <ShellFrame member={member}>{children}</ShellFrame>
    </ThemeProvider>
  );
}

function ShellFrame({ member, children }: { member: Member; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const firstLetter = member.display_name.slice(0, 1);
  const hour = new Date().getHours();
  const greeting = hour < 11 ? "صباح الخير" : hour < 17 ? "نهارك زين" : "مسا الخير";

  async function signOut() {
    setSigningOut(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="app-backdrop min-h-screen md:flex">
      <aside className="sticky top-0 hidden h-screen w-[252px] shrink-0 flex-col border-l border-line/80 bg-surface/50 px-4 py-5 backdrop-blur-xl md:flex">
        <Link href="/world" className="mb-8 flex items-center gap-3 rounded-2xl px-2 py-1.5">
          <span className="grid h-11 w-11 place-items-center rounded-[1.1rem] bg-accent text-white shadow-md shadow-accent/20">
            <Heart size={18} fill="currentColor" strokeWidth={1.8} />
          </span>
          <span>
            <span className="display-serif block text-sm font-bold tracking-[.12em]">OUR WORLD</span>
            <span className="mt-1 block text-[.62rem] tracking-[.08em] text-muted">OUR SHARED WORLD</span>
          </span>
        </Link>

        <p className="mb-3 px-3 text-[.65rem] font-semibold tracking-[.16em] text-muted/75">مساحتكم</p>
        <nav className="space-y-1" aria-label="التنقل الرئيسي">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href !== "/world" && pathname.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                className={`focus-ring group flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm transition ${active ? "bg-accent-soft font-semibold text-accent-strong" : "text-muted hover:bg-surface-raised hover:text-ink"}`}
              >
                <Icon size={18} strokeWidth={active ? 2.1 : 1.7} className={active ? "text-accent" : "text-muted group-hover:text-accent"} />
                <span>{label}</span>
                {active && <span className="mr-auto h-1.5 w-1.5 rounded-full bg-accent" />}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto">
          <div className="relative mb-3 overflow-hidden rounded-[1.35rem] border border-accent/10 bg-accent-soft/60 p-4">
            <div className="absolute -left-5 -top-5 h-20 w-20 rounded-full bg-white/40 blur-xl" />
            <div className="relative flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold">عالم مشترك</p>
                <p className="mt-1 text-[.68rem] leading-5 text-muted">المحتوى المشترك يراه كل حساب مسجّل.</p>
              </div>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface/80 text-accent"><Shield size={16} /></span>
            </div>
          </div>

          <Link href="/settings" className={`flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm transition ${pathname.startsWith("/settings") ? "bg-accent-soft font-semibold text-accent-strong" : "text-muted hover:bg-surface-raised hover:text-ink"}`}>
            <Settings2 size={18} /> الإعدادات
          </Link>
          {member.is_admin && (
            <Link href="/admin" className={`mt-1 flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm transition ${pathname.startsWith("/admin") ? "bg-accent-soft font-semibold text-accent-strong" : "text-muted hover:bg-surface-raised hover:text-ink"}`}>
              <SunMoon size={18} /> مساحة المالكين
            </Link>
          )}

          <div className="mt-5 flex items-center gap-3 border-t border-line pt-4">
            <Link href="/profile" className="focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-xl">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/70 text-sm font-semibold ${member.persona_id === "raouf" ? "bg-[#e5ecf5] text-[#527095]" : "bg-[#f4e3e9] text-[#995d71]"}`}>{firstLetter}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{member.display_name}</span>
                <span className="mt-0.5 block text-[.68rem] text-muted">ملفي الشخصي</span>
              </span>
            </Link>
            <button onClick={signOut} disabled={signingOut} title="تسجيل الخروج" className="focus-ring grid h-9 w-9 place-items-center rounded-xl text-muted transition hover:bg-surface-raised hover:text-accent disabled:opacity-50">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col pb-[76px] md:pb-0">
        <header className="sticky top-0 z-30 border-b border-line/70 bg-background/75 px-4 py-3 backdrop-blur-xl sm:px-7 md:px-10">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/world" className="grid h-10 w-10 shrink-0 place-items-center rounded-[1rem] bg-accent text-white md:hidden" aria-label="الرئيسية"><Heart size={17} fill="currentColor" /></Link>
              <div className="min-w-0">
                <p className="truncate text-xs text-muted">{greeting}، {member.display_name}</p>
                <p className="mt-0.5 truncate text-sm font-semibold sm:text-base">حياك في عالمكم</p>
              </div>
            </div>
            <div className="relative flex items-center gap-2">
                <span className="hidden items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-2 text-[.7rem] text-muted sm:flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[#7ba187]" /> عالم مشترك للأعضاء
              </span>
              <button onClick={() => setMenuOpen((open) => !open)} className="focus-ring flex items-center gap-2 rounded-full border border-line bg-surface/80 py-1.5 pl-2 pr-1.5 transition hover:bg-surface-raised">
                <span className={`grid h-8 w-8 place-items-center rounded-full text-xs font-semibold ${member.persona_id === "raouf" ? "bg-[#e5ecf5] text-[#527095]" : "bg-[#f4e3e9] text-[#995d71]"}`}>{firstLetter}</span>
                <span className="hidden text-xs font-medium sm:inline">{member.display_name}</span>
                <ChevronDown size={14} className="ml-1 text-muted" />
              </button>
              {menuOpen && (
                <div className="glass-panel absolute left-0 top-12 z-50 w-48 rounded-2xl p-2 shadow-xl">
                  <Link onClick={() => setMenuOpen(false)} href="/profile" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-accent-soft"><UserRound size={15} /> ملفي الشخصي</Link>
                  <Link onClick={() => setMenuOpen(false)} href="/settings" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-accent-soft"><Settings2 size={15} /> الإعدادات</Link>
                  <button onClick={signOut} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-rose-700 hover:bg-rose-50"><LogOut size={15} /> تسجيل الخروج</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 py-5 sm:px-7 sm:py-7 md:px-10 md:py-9">
          {children}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface/95 px-2 pb-[max(env(safe-area-inset-bottom),.4rem)] pt-2 backdrop-blur-xl md:hidden" aria-label="التنقل">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/world" && pathname.startsWith(`${href}/`));
          return (
            <Link key={href} href={href} className={`focus-ring flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl text-[.62rem] transition ${active ? "text-accent-strong" : "text-muted"}`}>
              <span className={`grid h-7 w-9 place-items-center rounded-xl ${active ? "bg-accent-soft" : ""}`}><Icon size={17} /></span>
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
