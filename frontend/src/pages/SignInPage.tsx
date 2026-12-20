import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import { Alert } from '../components/common/Alert';
import { Button } from '../components/common/Button';
import { Loading } from '../components/common/Loading';
import { useAuth } from '../contexts/AuthContext';
import { apiErrorMessage } from '../services/apiClient';
import { accountsApi } from '../services/accounts';
import { AuthStory } from '../components/common/AuthStory';

function GoogleMark() {
  return <svg aria-hidden="true" className="auth-google-mark" viewBox="0 0 24 24">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.29h6.44a5.5 5.5 0 0 1-2.39 3.61v2.77h3.87c2.27-2.09 3.57-5.17 3.57-8.4Z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.96-1.08 7.95-2.93l-3.87-2.77c-1.08.72-2.46 1.15-4.08 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v2.85A12 12 0 0 0 12 24Z" />
    <path fill="#FBBC05" d="M5.27 14.49A7.2 7.2 0 0 1 4.9 12c0-.86.15-1.7.37-2.49V6.66H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.34l4-2.85Z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.45-3.45C17.95 1.16 15.24 0 12 0A12 12 0 0 0 1.27 6.66l4 2.85C6.22 6.86 8.87 4.75 12 4.75Z" />
  </svg>;
}

export function SignInPage() {
  const { account, loading, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <div className="auth-loading"><Loading label="Checking your account…" /></div>;
  if (account) return <Navigate to="/" replace />;
  const googleError = params.get('error');

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true);
    try { await login(email, password); navigate('/', { replace: true }); }
    catch (cause) { setError(apiErrorMessage(cause, 'Sign in could not be completed.')); }
    finally { setBusy(false); }
  }

  return <section className="auth-page auth-page-signin">
    <div className="auth-layout">
    <AuthStory mode="signin" />
    <div className="auth-card">
      <header className="auth-heading">
        <p className="auth-eyebrow">Passenger account</p>
        <h1>Welcome back</h1>
        <p className="auth-description">Sign in to see your bookings and saved passenger details.</p>
      </header>
      {googleError === 'cancelled' && <Alert tone="info" className="auth-alert">Google sign-in was cancelled.</Alert>}
      {googleError === 'google-unconfigured' && <Alert tone="info" className="auth-alert">Google sign-in is not configured on this server yet. Use your email and password or contact the site administrator.</Alert>}
      {googleError && googleError !== 'cancelled' && googleError !== 'google-unconfigured' && <Alert tone="error" className="auth-alert">Google sign-in could not be completed. Check the Google OAuth setup or try again.</Alert>}
      {error && <Alert tone="error" className="auth-alert">{error}</Alert>}
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-field">
          <label htmlFor="signin-email">Email address</label>
          <div className="auth-input-wrap"><Mail aria-hidden="true" size={18} /><input id="signin-email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} /></div>
        </div>
        <div className="auth-field">
          <label htmlFor="signin-password">Password</label>
          <div className="auth-input-wrap"><LockKeyhole aria-hidden="true" size={18} /><input id="signin-password" type={passwordVisible ? 'text' : 'password'} autoComplete="current-password" required placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} /><button className="auth-password-toggle" type="button" aria-label={passwordVisible ? 'Hide password' : 'Show password'} aria-pressed={passwordVisible} onClick={() => setPasswordVisible((visible) => !visible)}>{passwordVisible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
        </div>
        <Button className="auth-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
      <div className="auth-divider" aria-hidden="true"><span />or<span /></div>
      <button type="button" onClick={() => accountsApi.googleSignIn()} className="auth-google-button"><GoogleMark /><span>Continue with Google</span></button>
      <p className="auth-secondary">New to AUVORA? <Link to="/register">Create an account</Link></p>
      <p className="auth-guest"><Link to="/bookings">Retrieve a guest booking</Link></p>
    </div>
    </div>
  </section>;
}
