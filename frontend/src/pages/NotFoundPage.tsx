import { ArrowLeft, SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return <div className="mx-auto grid max-w-xl justify-items-center px-4 py-24 text-center sm:px-6"><span className="grid size-14 place-items-center rounded-full bg-slate-100 text-slate-500"><SearchX size={24} /></span><p className="mt-6 text-xs font-bold uppercase tracking-[.15em] text-blue">404 · Page not found</p><h1 className="mt-2 font-display text-3xl font-extrabold text-navy">This stop isn’t on the route.</h1><p className="mt-3 text-sm leading-6 text-muted">The page may have moved, or its address may be incorrect.</p><Link to="/" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue px-5 text-sm font-semibold text-white hover:bg-blue-700"><ArrowLeft size={16} /> Return home</Link></div>;
}
