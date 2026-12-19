import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Armchair, CalendarDays, CircleUserRound, ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react';
import { Alert } from '../components/common/Alert';
import { Button } from '../components/common/Button';
import { Loading } from '../components/common/Loading';
import { useAuth } from '../contexts/AuthContext';
import { accountsApi } from '../services/accounts';
import { apiErrorMessage } from '../services/apiClient';
import type { AccountBookingDto, SavedPassengerDto } from '../types/api';
import { formatDate } from '../utils/dates';

type PassengerDraft = { name: string; age: string; gender: string; label: 'Self' | 'Family' | 'Other' };
const blankPassenger: PassengerDraft = { name: '', age: '', gender: '', label: 'Other' };
const filters = ['all', 'upcoming', 'completed', 'cancelled'] as const;
type HistoryFilter = typeof filters[number];
function timeLabel(value: string | null) {
  if (!value) return 'Time unavailable';
  const [hours, minutes] = value.slice(11, 16).split(':').map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export function AccountPage() {
  const { account, loading, setAccount } = useAuth();
  const location = useLocation();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [passengers, setPassengers] = useState<SavedPassengerDto[]>([]);
  const [bookings, setBookings] = useState<AccountBookingDto[]>([]);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [draft, setDraft] = useState<PassengerDraft>(blankPassenger);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [claimPnr, setClaimPnr] = useState('');
  const [claimContact, setClaimContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function refreshLists(nextFilter = filter) {
    const [saved, history] = await Promise.all([accountsApi.passengers(), accountsApi.bookings(nextFilter)]);
    setPassengers(saved); setBookings(history);
  }
  useEffect(() => {
    if (!account) return;
    setFullName(account.full_name); setPhone(account.phone || '');
    void refreshLists().catch((cause) => setError(apiErrorMessage(cause, 'Your account data could not be loaded.')));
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

  async function changeFilter(next: HistoryFilter) {
    setFilter(next); setError('');
    try { setBookings(await accountsApi.bookings(next)); }
    catch (cause) { setError(apiErrorMessage(cause, 'Booking history could not be loaded.')); }
  }

  async function claimBooking(event: FormEvent) {
    event.preventDefault(); setBusy(true); setNotice(''); setError('');
    try { await accountsApi.claimBooking(claimPnr, claimContact); setClaimPnr(''); setClaimContact(''); await refreshLists(); setNotice('Booking added to your account.'); }
    catch (cause) { setError(apiErrorMessage(cause, 'Booking could not be linked. Check the PNR and booking contact.')); }
    finally { setBusy(false); }
  }

  async function cancelBooking(pnr: string) {
    if (!window.confirm(`Cancel booking ${pnr}?`)) return;
    setError('');
    try { await accountsApi.cancelBooking(pnr); await refreshLists(); setNotice('Booking cancelled.'); }
    catch (cause) { setError(apiErrorMessage(cause, 'Booking could not be cancelled.')); }
  }

  const now = new Date();
  return <div className="mx-auto max-w-7xl px-4 py-9 sm:px-6 lg:px-8 lg:py-12">
    <header className="mb-7 flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-4"><span className="grid size-12 place-items-center rounded-xl bg-sky text-blue"><CircleUserRound size={24} /></span><div><p className="text-xs font-bold uppercase tracking-[.14em] text-blue">My account</p><h1 className="mt-1 font-display text-3xl font-extrabold text-navy">Hello, {account.full_name.split(' ')[0]}</h1></div></div><p className="text-sm text-muted">{account.email}</p></header>
    {notice && <Alert tone="success" className="mb-5">{notice}</Alert>}{error && <Alert tone="error" className="mb-5">{error}</Alert>}
    {new URLSearchParams(location.search).get('welcome') === 'google' && <Alert tone="success" className="mb-5">Your Google account is connected. Add a mobile number to your profile to prefill future bookings.</Alert>}
    <nav className="mb-6 flex flex-wrap gap-2" aria-label="Account sections"><a className="rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-blue hover:bg-sky" href="#profile">My profile</a><a className="rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-blue hover:bg-sky" href="#saved-passengers">Saved passengers</a><a className="rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold text-blue hover:bg-sky" href="#booking-history">Booking history</a></nav>
    <div className="grid gap-6 lg:grid-cols-[.82fr_1.18fr]">
      <div className="space-y-6">
        <section id="profile" className="scroll-mt-24 rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
          <h2 className="font-display text-xl font-bold text-navy">Profile information</h2><p className="mt-1 text-sm text-muted">Your email is used for sign-in and cannot be changed here.</p>
          <form className="mt-5 space-y-4" onSubmit={saveProfile}><div><label className="field-label" htmlFor="account-name">Full name</label><input id="account-name" required minLength={2} maxLength={100} className="field-control" value={fullName} onChange={(event) => setFullName(event.target.value)} /></div><div><label className="field-label" htmlFor="account-email">Email address</label><input id="account-email" type="email" className="field-control bg-canvas" value={account.email} readOnly /></div><div><label className="field-label" htmlFor="account-phone">Mobile number</label><input id="account-phone" type="tel" inputMode="numeric" required pattern="[0-9]{10,15}" minLength={10} maxLength={15} className="field-control" value={phone} onChange={(event) => setPhone(event.target.value)} /></div><Button disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</Button></form>
        </section>
        <section id="saved-passengers" className="scroll-mt-24 rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-center gap-2"><Armchair size={19} className="text-blue" /><h2 className="font-display text-xl font-bold text-navy">Saved passengers</h2></div><p className="mt-1 text-sm text-muted">Save only details you need for future bus reservations.</p>
          <div className="mt-4 space-y-2">{passengers.map((item) => <article key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-line p-3"><div><p className="font-semibold text-navy">{item.name} <span className="ml-1 rounded bg-canvas px-2 py-0.5 text-xs font-medium text-muted">{item.label}</span></p><p className="mt-1 text-xs text-muted">Age {item.age} · {item.gender}</p></div><div className="flex gap-1"><button type="button" aria-label={`Edit ${item.name}`} onClick={() => startEdit(item)} className="grid size-9 place-items-center rounded-md text-blue hover:bg-sky"><Pencil size={16} /></button><button type="button" aria-label={`Delete ${item.name}`} onClick={() => void removePassenger(item.id)} className="grid size-9 place-items-center rounded-md text-danger hover:bg-red-50"><Trash2 size={16} /></button></div></article>)}{!passengers.length && <p className="rounded-lg bg-canvas px-4 py-3 text-sm text-muted">No saved passengers yet.</p>}</div>
          <form className="mt-5 space-y-3 border-t border-line pt-5" onSubmit={savePassenger}><h3 className="text-sm font-semibold text-navy">{editingId ? 'Edit passenger' : 'Add passenger'}</h3><div><label className="field-label" htmlFor="saved-name">Full name</label><input id="saved-name" required minLength={2} maxLength={100} className="field-control" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></div><div className="grid grid-cols-2 gap-3"><div><label className="field-label" htmlFor="saved-age">Age</label><input id="saved-age" type="number" min={1} max={120} required className="field-control" value={draft.age} onChange={(event) => setDraft({ ...draft, age: event.target.value })} /></div><div><label className="field-label" htmlFor="saved-gender">Gender</label><select id="saved-gender" required className="field-control" value={draft.gender} onChange={(event) => setDraft({ ...draft, gender: event.target.value })}><option value="">Choose</option><option>Female</option><option>Male</option><option>Non-binary</option><option>Prefer not to say</option></select></div></div><div><label className="field-label" htmlFor="saved-label">Relationship label</label><select id="saved-label" className="field-control" value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value as PassengerDraft['label'] })}><option>Self</option><option>Family</option><option>Other</option></select></div><div className="flex gap-2"><Button disabled={busy}><Plus size={16} />{editingId ? 'Save passenger' : 'Add passenger'}</Button>{editingId && <Button type="button" variant="secondary" onClick={() => { setEditingId(null); setDraft(blankPassenger); }}>Discard</Button>}</div></form>
        </section>
      </div>
      <div className="space-y-6">
        <section id="booking-history" className="scroll-mt-24 rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><ClipboardList size={19} className="text-blue" /><h2 className="font-display text-xl font-bold text-navy">Booking history</h2></div><Link to="/bookings" className="text-sm font-semibold text-blue hover:text-blue-700">Retrieve a guest booking</Link></div>
          <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Booking history filter">{filters.map((value) => <button key={value} type="button" role="tab" aria-selected={filter === value} onClick={() => void changeFilter(value)} className={`rounded-md border px-3 py-2 text-xs font-semibold capitalize ${filter === value ? 'border-blue bg-sky text-blue' : 'border-line text-muted hover:bg-canvas'}`}>{value}</button>)}</div>
          <div className="mt-4 space-y-3">{bookings.map((booking) => {
            const departure = booking.departure_at ? new Date(booking.departure_at.replace(' ', 'T')) : null;
            const canCancel = booking.status === 'CONFIRMED' && Boolean(departure && departure > now);
            return <article key={booking.pnr} className="rounded-lg border border-line p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-navy">{booking.origin} <span className="text-blue">→</span> {booking.destination}</p><p className="mt-1 text-xs text-muted">{booking.bus_name} · {booking.bus_type}</p></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${booking.status === 'CONFIRMED' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{booking.status}</span></div>
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted"><span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />{formatDate(booking.travel_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span><span>Booking #{booking.id}</span><span>PNR {booking.pnr}</span><span>{timeLabel(booking.departure_at)} → {timeLabel(booking.arrival_at)}</span></p>
              <p className="mt-3 text-sm text-slate-700">Seat{booking.seat_numbers.length === 1 ? '' : 's'} {booking.seat_numbers.join(', ')} · {(booking.passengers ?? []).map((person) => person.name).join(', ')}</p><div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3"><p className="font-semibold text-navy">{booking.total_fare_inr == null ? 'Fare unavailable' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(booking.total_fare_inr)}</p><div className="flex flex-wrap gap-2"><Link to={`/confirmation/${encodeURIComponent(booking.pnr)}`} className="rounded-md border border-line px-3 py-2 text-xs font-semibold text-navy hover:bg-canvas">View ticket</Link>{canCancel && <button type="button" onClick={() => void cancelBooking(booking.pnr)} className="rounded-md border border-danger/30 px-3 py-2 text-xs font-semibold text-danger hover:bg-red-50">Cancel</button>}</div></div></article>;
          })}{!bookings.length && <div className="rounded-lg bg-canvas px-5 py-8 text-center"><ClipboardList size={24} className="mx-auto text-muted" /><p className="mt-3 font-semibold text-navy">No {filter === 'all' ? '' : `${filter} `}bookings found</p><p className="mt-1 text-sm text-muted">Your account booking history will appear here.</p><Link to="/search" className="mt-3 inline-flex text-sm font-semibold text-blue">Find a bus</Link></div>}</div>
        </section>
        <section className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6"><h2 className="font-display text-lg font-bold text-navy">Link an existing booking</h2><p className="mt-1 text-sm text-muted">Add a previous guest reservation using its PNR and the email address or phone used when booking.</p><form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={claimBooking}><div><label className="field-label" htmlFor="claim-pnr">PNR</label><input id="claim-pnr" required className="field-control" value={claimPnr} onChange={(event) => setClaimPnr(event.target.value.toUpperCase())} /></div><div><label className="field-label" htmlFor="claim-contact">Booking email or phone</label><input id="claim-contact" required className="field-control" value={claimContact} onChange={(event) => setClaimContact(event.target.value)} /></div><Button className="sm:col-span-2" disabled={busy}>Link booking</Button></form></section>
      </div>
    </div>
  </div>;
}
