import { ArrowRight, ShieldCheck } from 'lucide-react';
import { Brand } from '../layout/Brand';

export function AuthStory({ mode }: { mode: 'signin' | 'register' }) {
  return <aside className="auth-story" aria-label="AUVORA passenger account">
    {mode === 'signin' ? <div className="auth-story-brand"><Brand dark /></div> : <span className="auth-story-mark" aria-hidden="true">A</span>}
    {mode === 'register' && <p className="auth-story-kicker">AUVORA · YOUR JOURNEY, YOUR WAY.</p>}
    <h2>{mode === 'signin' ? <>Your trips,<br /><em>all in one place.</em></> : <>Make every<br /><em>journey easier.</em></>}</h2>
    <p className="auth-story-copy">{mode === 'signin' ? 'Sign in to review your reservations, keep passenger details ready, and get back to planning.' : 'Create a passenger account to keep your bookings and traveller details together.'}</p>
    <div className="auth-story-trust"><ShieldCheck size={18} /><span>Your account is handled securely.</span><ArrowRight size={16} /></div>
  </aside>;
}
