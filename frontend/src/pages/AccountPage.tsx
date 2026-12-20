import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Armchair, ArrowRight, CircleUserRound, Pencil, Plus, TicketCheck, Trash2 } from 'lucide-react';
import { Alert } from '../components/common/Alert';
import { Button } from '../components/common/Button';
import { Loading } from '../components/common/Loading';
import { useAuth } from '../contexts/AuthContext';
import { accountsApi } from '../services/accounts';
import { apiErrorMessage } from '../services/apiClient';
import type { SavedPassengerDto } from '../types/api';

type PassengerDraft = { name: string; age: string; gender: string; label: 'Self' | 'Family' | 'Other' };
const blankPassenger: PassengerDraft = { name: '', age: '', gender: '', label: 'Other' };
export function AccountPage() {
  const { account, loading, setAccount } = useAuth();
  const location = useLocation();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [passengers, setPassengers] = useState<SavedPassengerDto[]>([]);
  const [draft, setDraft] = useState<PassengerDraft>(blankPassenger);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function refreshPassengers() {
    setPassengers(await accountsApi.passengers());
  }
  useEffect(() => {
    if (!account) return;
    setFullName(account.full_name); setPhone(account.phone || '');
    void refreshPassengers().catch((cause) => setError(apiErrorMessage(cause, 'Your account data could not be loaded.')));
  }, [account?.id]);

  if (loading) return <div className="mx-auto max-w-7xl px-4 py-12"><Loading label="Loading your account…" /></div>;
  if (!account) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;

  async function saveProfile(event: FormEvent) {
    event.preventDefault(); setBusy(true); setNotice(''); setError('');
    try { const saved = await accountsApi.updateProfile({ full_name: fullName, phone }); setAccount(saved); setNotice('Your profile has been updated.'); }
    catch (cause) { setError(apiErrorMessage(cause, 'Your profile could not be updated.')); }
    finally { setBusy(false); }
  }

  function startEdit(item: SavedPassengerDto) {
    setEditingId(item.id); setDraft({ name: item.name, age: String(item.age), gender: item.gender, label: item.label });
  }

  async function savePassenger(event: FormEvent) {
    event.preventDefault(); setBusy(true); setNotice(''); setError('');
    const payload = { ...draft, age: Number(draft.age) };
    try {
      if (editingId) await accountsApi.updatePassenger(editingId, payload);
      else await accountsApi.addPassenger(payload);
      setDraft(blankPassenger); setEditingId(null); setPassengers(await accountsApi.passengers()); setNotice('Saved passenger details updated.');
    } catch (cause) { setError(apiErrorMessage(cause, 'Passenger details could not be saved.')); }
    finally { setBusy(false); }
  }

  async function removePassenger(id: number) {
    if (!window.confirm('Delete these saved passenger details?')) return;
    try { await accountsApi.deletePassenger(id); setPassengers(await accountsApi.passengers()); setNotice('Saved passenger deleted.'); }
    catch (cause) { setError(apiErrorMessage(cause, 'Passenger details could not be deleted.')); }
  }

  return <main className="page-shell page-shell-wide">
    <header className="account-welcome mb-6 flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-4"><span className="grid size-12 place-items-center rounded-xl border border-white/15 bg-white/5 text-peach"><CircleUserRound size={23} /></span><div><p className="page-eyebrow page-eyebrow-light">Passenger account</p><h1 className="mt-1 font-display text-3xl font-extrabold text-cream">Hello, {account.full_name.split(' ')[0]}</h1></div></div><p className="account-email text-sm text-white/75">{account.email}</p></header>
    {notice && <Alert tone="success" className="mb-5">{notice}</Alert>}{error && <Alert tone="error" className="mb-5">{error}</Alert>}
    {new URLSearchParams(location.search).get('welcome') === 'google' && <Alert tone="success" className="mb-5">Your Google account is connected. Add a mobile number to your profile to prefill future bookings.</Alert>}
    <nav className="account-tabs mb-5 flex flex-wrap gap-2" aria-label="Account sections"><a className="rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold text-blue hover:bg-sky" href="#profile">My profile</a><a className="rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold text-blue hover:bg-sky" href="#saved-passengers">Saved passengers</a><Link className="rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold text-blue hover:bg-sky" to="/bookings">My Bookings</Link></nav>
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <section id="profile" className="account-panel scroll-mt-24">
          <h2 className="font-display text-xl font-bold text-navy">Profile information</h2><p className="mt-1 text-sm text-muted">Your email is used for sign-in and cannot be changed here.</p>
          <form className="mt-5 space-y-4" onSubmit={saveProfile}><div><label className="field-label" htmlFor="account-name">Full name</label><input id="account-name" required minLength={2} maxLength={100} className="field-control" value={fullName} onChange={(event) => setFullName(event.target.value)} /></div><div><label className="field-label" htmlFor="account-email">Email address</label><input id="account-email" type="email" className="field-control bg-canvas" value={account.email} readOnly /></div><div><label className="field-label" htmlFor="account-phone">Mobile number</label><input id="account-phone" type="tel" inputMode="numeric" required pattern="[0-9]{10,15}" minLength={10} maxLength={15} className="field-control" value={phone} onChange={(event) => setPhone(event.target.value)} /></div><Button disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</Button></form>
        </section>
        <section id="saved-passengers" className="account-panel scroll-mt-24">
          <div className="flex items-center gap-2"><Armchair size={19} className="text-blue" /><h2 className="font-display text-xl font-bold text-navy">Saved passengers</h2></div><p className="mt-1 text-sm text-muted">Save only details you need for future bus reservations.</p>
          <div className="mt-4 space-y-2">{passengers.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-3"><div className="min-w-0"><p className="font-semibold text-navy break-words">{item.name} <span className="ml-1 rounded bg-canvas px-2 py-0.5 text-xs font-medium text-muted">{item.label}</span></p><p className="mt-1 text-xs text-muted">Age {item.age} · {item.gender}</p></div><div className="flex shrink-0 gap-1"><button type="button" aria-label={`Edit ${item.name}`} onClick={() => startEdit(item)} className="grid size-9 place-items-center rounded-md text-blue hover:bg-sky"><Pencil size={16} /></button><button type="button" aria-label={`Delete ${item.name}`} onClick={() => void removePassenger(item.id)} className="grid size-9 place-items-center rounded-md text-danger hover:bg-red-50"><Trash2 size={16} /></button></div></article>)}{!passengers.length && <p className="rounded-lg bg-canvas px-4 py-3 text-sm text-muted">No saved passengers yet.</p>}</div>
          <form className="mt-5 space-y-3 border-t border-line pt-5" onSubmit={savePassenger}><h3 className="text-sm font-semibold text-navy">{editingId ? 'Edit passenger' : 'Add passenger'}</h3><div><label className="field-label" htmlFor="saved-name">Full name</label><input id="saved-name" required minLength={2} maxLength={100} className="field-control" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></div><div className="grid grid-cols-2 gap-3"><div><label className="field-label" htmlFor="saved-age">Age</label><input id="saved-age" type="number" min={1} max={120} required className="field-control" value={draft.age} onChange={(event) => setDraft({ ...draft, age: event.target.value })} /></div><div><label className="field-label" htmlFor="saved-gender">Gender</label><select id="saved-gender" required className="field-control" value={draft.gender} onChange={(event) => setDraft({ ...draft, gender: event.target.value })}><option value="">Choose</option><option>Female</option><option>Male</option><option>Non-binary</option><option>Prefer not to say</option></select></div></div><div><label className="field-label" htmlFor="saved-label">Relationship label</label><select id="saved-label" className="field-control" value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value as PassengerDraft['label'] })}><option>Self</option><option>Family</option><option>Other</option></select></div><div className="flex gap-2"><Button disabled={busy}><Plus size={16} />{editingId ? 'Save passenger' : 'Add passenger'}</Button>{editingId && <Button type="button" variant="secondary" onClick={() => { setEditingId(null); setDraft(blankPassenger); }}>Discard</Button>}</div></form>
        </section>
      </div>
      <section className="account-panel account-bookings-link self-start"><span className="account-bookings-icon"><TicketCheck size={23} /></span><p className="page-eyebrow mt-5">Your travel</p><h2 className="mt-2 font-display text-2xl font-bold text-navy">My Bookings</h2><p className="mt-2 max-w-md text-sm leading-6 text-muted">View upcoming and past trips, manage your reservations, retrieve guest bookings, or link a booking to your account.</p><Link to="/bookings" className="account-bookings-action">Open My Bookings <ArrowRight size={17} /></Link></section>
    </div>
  </main>;
}
