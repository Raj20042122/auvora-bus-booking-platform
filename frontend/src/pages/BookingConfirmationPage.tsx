import { useEffect, useState } from 'react';
import { ArrowRight, Check, Clipboard, Printer } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Alert } from '../components/common/Alert';
import { Loading } from '../components/common/Loading';
import { BookingSummaryCard } from '../components/booking/BookingSummaryCard';
import { apiErrorMessage } from '../services/apiClient';
import { bookingsApi } from '../services/bookings';
import type { BookingSummary } from '../types/api';

export function BookingConfirmationPage() {
  const { pnr = '' } = useParams();
  const location = useLocation();
  const [summary, setSummary] = useState<BookingSummary>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const contact = sessionStorage.getItem(`auvora-booking-contact:${pnr}`) || undefined;
    bookingsApi.summary(pnr, contact).then((value) => { if (active) setSummary(value); })
      .catch((cause: unknown) => { if (active) setError(apiErrorMessage(cause, 'The booking confirmation could not be loaded.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [pnr]);

  useEffect(() => {
    if (!summary || new URLSearchParams(location.search).get('print') !== '1') return;
    const timer = window.setTimeout(() => window.print(), 250);
    return () => window.clearTimeout(timer);
  }, [location.search, summary]);

  async function copyReference() {
    if (!summary) return;
    try { await navigator.clipboard.writeText(summary.booking.pnr); setCopied(true); window.setTimeout(() => setCopied(false), 2000); }
    catch { setError('Clipboard access is unavailable. You can select and copy the reference above.'); }
  }

  if (loading) return <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6"><Loading label="Retrieving your booking confirmation…" /></div>;
  if (error || !summary) return <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6"><Alert tone="error">{error || 'Booking confirmation unavailable.'}<div className="mt-3"><Link to="/bookings" className="font-semibold underline">Look up a booking</Link></div></Alert></div>;

  const firstNameRaw = summary.booking.passenger_name.trim().split(/\s+/)[0] || 'Traveller';
  const firstName = firstNameRaw.charAt(0).toUpperCase() + firstNameRaw.slice(1);
  const isConfirmed = summary.booking.status.toUpperCase() === 'CONFIRMED';

  return <main className="confirmation-shell">
    <div className="confirmation-hero-row print:hidden">
      <span className={`confirmation-hero-icon ${isConfirmed ? '' : 'is-cancelled'}`} aria-hidden="true"><Check size={20} strokeWidth={2.5} /></span>
      <div>
        <p className="confirmation-hero-eyebrow">Booking {summary.booking.status.toLowerCase()}</p>
        <h1>You’re all set, {firstName}.</h1>
      </div>
      <p className="confirmation-hero-note">Keep your booking reference handy for boarding or managing your reservation.</p>
    </div>

    {error && <Alert tone="info" className="mb-4 print:hidden">{error}</Alert>}

    <div className="printable"><BookingSummaryCard summary={summary} /></div>

    <div className="confirmation-actions print:hidden">
      <button type="button" onClick={() => void copyReference()} className="confirmation-btn-secondary">
        {copied ? <Check size={16} /> : <Clipboard size={16} />}
        <span>{copied ? 'PNR copied' : 'Copy PNR'}</span>
      </button>
      <button type="button" onClick={() => window.print()} className="confirmation-btn-primary">
        <Printer size={16} />
        <span>Print / save as PDF</span>
      </button>
      <Link to="/bookings" className="confirmation-btn-link">
        <span>My Bookings</span>
        <ArrowRight size={16} />
      </Link>
    </div>
  </main>;
}
