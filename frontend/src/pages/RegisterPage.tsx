import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { LockKeyhole, Mail, Phone, UserRound } from 'lucide-react';
import { Alert } from '../components/common/Alert';
import { Button } from '../components/common/Button';
import { Loading } from '../components/common/Loading';
import { useAuth } from '../contexts/AuthContext';
import { apiErrorMessage } from '../services/apiClient';
import { AuthStory } from '../components/common/AuthStory';

export function RegisterPage() {
  const { account, loading, register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading) return <div className="auth-loading"><Loading label="Checking your account…" /></div>;
  if (account) return <Navigate to="/" replace />;
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    if (password.length < 10) { setError('Use at least 10 characters for your password.'); return; }
    setBusy(true);
    try { await register({ full_name: fullName, email, phone, password }); navigate('/', { replace: true }); }
    catch (cause) { setError(apiErrorMessage(cause, 'Your account could not be created.')); }
    finally { setBusy(false); }
  }
  return <section className="auth-page auth-page-register">
    <div className="auth-layout">
    <AuthStory mode="register" />
    <div className="auth-card">
      <header className="auth-heading">
        <p className="auth-eyebrow">Passenger account</p>
        <h1>Create your account</h1>
        <p className="auth-description">Save passenger details and keep your trip bookings together.</p>
      </header>
      {error && <Alert tone="error" className="auth-alert">{error}</Alert>}
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field"><label htmlFor="register-name">Full name</label><div className="auth-input-wrap"><UserRound aria-hidden="true" size={18} /><input id="register-name" autoComplete="name" required minLength={2} maxLength={100} placeholder="Your full name" value={fullName} onChange={(event) => setFullName(event.target.value)} /></div></div>
        <div className="auth-field"><label htmlFor="register-email">Email address</label><div className="auth-input-wrap"><Mail aria-hidden="true" size={18} /><input id="register-email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} /></div></div>
        <div className="auth-field"><label htmlFor="register-phone">Mobile number</label><div className="auth-input-wrap"><Phone aria-hidden="true" size={18} /><input id="register-phone" type="tel" inputMode="numeric" autoComplete="tel" required pattern="[0-9]{10,15}" minLength={10} maxLength={15} placeholder="10 to 15 digits" value={phone} onChange={(event) => setPhone(event.target.value)} /></div><p className="auth-hint">Enter 10 to 15 digits.</p></div>
        <div className="auth-field"><label htmlFor="register-password">Password</label><div className="auth-input-wrap"><LockKeyhole aria-hidden="true" size={18} /><input id="register-password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} placeholder="At least 10 characters" value={password} onChange={(event) => setPassword(event.target.value)} /></div><p className="auth-hint">Use at least 10 characters.</p></div>
        <div className="auth-field"><label htmlFor="register-confirm">Confirm password</label><div className="auth-input-wrap"><LockKeyhole aria-hidden="true" size={18} /><input id="register-confirm" type="password" autoComplete="new-password" required placeholder="Re-enter your password" value={confirm} onChange={(event) => setConfirm(event.target.value)} /></div></div>
        <Button className="auth-submit" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</Button>
      </form>
      <p className="auth-secondary">Already have an account? <Link to="/sign-in">Sign in</Link></p>
    </div>
    </div>
  </section>;
}
