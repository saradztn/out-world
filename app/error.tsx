"use client";

import { useEffect } from "react";
import { Heart, RefreshCw } from "lucide-react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("Our World route error", { digest: error.digest }); }, [error.digest]);
  return (
    <main className="app-backdrop flex min-h-screen items-center justify-center px-5 py-10 text-center">
      <section className="glass-panel max-w-md rounded-[2rem] p-8 sm:p-10">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-[1.3rem] bg-accent-soft text-accent"><Heart size={23}/></span>
        <p className="mt-5 text-xs font-medium text-accent">على مهلكم</p>
        <h1 className="mt-2 text-2xl font-semibold">صار مشكل صغير.</h1>
        <p className="mt-2 text-sm leading-7 text-muted">ما قدرناش نفتحوا هذي الصفحة هاد المرة. جرّبوا من جديد.</p>
        <button onClick={() => reset()} className="focus-ring mt-6 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-strong"><RefreshCw size={15}/> جرّب مرة أخرى</button>
      </section>
    </main>
  );
}
