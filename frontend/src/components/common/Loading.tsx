import { LoaderCircle } from 'lucide-react';

export function Loading({ label = 'Loading' }: { label?: string }) {
  return <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-sm text-muted" role="status">
    <LoaderCircle className="animate-spin text-blue" size={25} aria-hidden="true" />
    <span>{label}</span>
  </div>;
}

export function TripSkeleton() {
  return <div className="animate-pulse rounded-2xl border border-line bg-white p-6 shadow-card" aria-label="Loading trips">
    <div className="flex flex-wrap items-center justify-between gap-5">
      <div className="space-y-3"><div className="h-4 w-40 rounded bg-slate-200" /><div className="h-3 w-28 rounded bg-slate-100" /></div>
      <div className="h-12 w-56 max-w-full rounded bg-slate-100" />
      <div className="h-10 w-28 rounded-lg bg-slate-200" />
    </div>
  </div>;
}
