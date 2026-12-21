"use client";

import { useEffect } from "react";
import { Popcorn, RefreshCw } from "lucide-react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("TOGETHER route error", { digest: error.digest }); }, [error.digest]);
  return (
    <main className="error-page">
      <section className="error-card">
        <span className="error-icon"><Popcorn size={23} /></span>
        <p className="eyebrow">TOGETHER 🍿</p>
        <h1>صار مشكل صغير.</h1>
        <p>ما قدرناش نفتحوا هذي الصفحة هاد المرة. جرّبوا من جديد.</p>
        <button className="button-primary" onClick={() => reset()}><RefreshCw size={15} /> جرّب مرة أخرى</button>
      </section>
    </main>
  );
}
