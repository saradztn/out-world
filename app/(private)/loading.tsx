export default function PrivateLoading() {
  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-5 sm:px-7 sm:py-7 md:px-10 md:py-9" aria-label="تحميل">
      <div className="h-7 w-32 animate-pulse rounded-full bg-accent-soft/70" />
      <div className="h-48 animate-pulse rounded-[2rem] bg-accent-soft/45" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[1,2,3,4].map((item)=><div key={item} className="h-32 animate-pulse rounded-[1.5rem] bg-accent-soft/35" />)}</div>
      <div className="grid gap-5 lg:grid-cols-2"><div className="h-60 animate-pulse rounded-[1.5rem] bg-accent-soft/30"/><div className="h-60 animate-pulse rounded-[1.5rem] bg-accent-soft/30"/></div>
    </div>
  );
}
