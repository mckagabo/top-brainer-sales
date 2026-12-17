export default function Loading() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading">
      <div className="h-7 w-48 rounded-full bg-slate-200 motion-safe:animate-pulse" />
      {[0, 1, 2].map(i => <div key={i} className="card space-y-3">
        <div className="h-3 w-1/3 rounded-full bg-slate-200 motion-safe:animate-pulse" />
        <div className="h-3 w-full rounded-full bg-slate-100 motion-safe:animate-pulse" />
        <div className="h-3 w-4/5 rounded-full bg-slate-100 motion-safe:animate-pulse" />
      </div>)}
    </div>
  );
}
