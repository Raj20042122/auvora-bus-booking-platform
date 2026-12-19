import { ArrowLeft, SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return <main className="page-shell page-shell-narrow"><section className="not-found-panel"><span className="not-found-icon"><SearchX size={24} /></span><p className="page-eyebrow mt-5">404 · Page not found</p><h1>This stop isn’t on the route.</h1><p>The page may have moved, or its address may be incorrect.</p><Link to="/" className="premium-link-button"><ArrowLeft size={16} /> Return home</Link></section></main>;
}
