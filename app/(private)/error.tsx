"use client";

import { useEffect } from "react";
import { RefreshCw } from "lucide-react";

export default function PrivateError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("Our World private route error", { digest: error.digest }); }, [error.digest]);
  return (
    <section className="glass-panel mx-auto my-10 flex min-h-[300px] w-full max-w-xl flex-col items-center justify-center rounded-[1.7rem] px-6 text-center">
      <p className="text-xs font-medium text-accent">المساحة ما زالت محفوظة</p>
      <h1 className="mt-2 text-2xl font-semibold">صار مشكل صغير في الصفحة.</h1>
      <p className="mt-2 text-sm leading-7 text-muted">ما تبدل حتى شيء في بياناتكم. جرّبوا تفتحوا الصفحة مرة أخرى.</p>
      <button onClick={() => reset()} className="focus-ring mt-5 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-strong"><RefreshCw size={15}/> إعادة المحاولة</button>
    </section>
  );
}
