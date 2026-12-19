import { useEffect, useState } from 'react';
import { ArrowRight, Check, Clipboard, Printer } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Alert } from '../components/common/Alert';
import { Button } from '../components/common/Button';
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
    try { await navigator.clipboard.writeText(summary.booking.pnr); setCopied(true); }
    catch { setError('Clipboard access is unavailable. You can select and copy the reference above.'); }
  }

  if (loading) return <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6"><Loading label="Retrieving your booking confirmation…" /></div>;
  if (error || !summary) return <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6"><Alert tone="error">{error || 'Booking confirmation unavailable.'}<div className="mt-3"><Link to="/bookings" className="font-semibold underline">Look up a booking</Link></div></Alert></div>;

  return <main className="page-shell page-shell-narrow">
    <section className="confirmation-banner print:hidden"><span className="confirmation-mark mx-auto grid place-items-center rounded-full"><Check size={24} strokeWidth={2.2} /></span><p className="mt-4 text-xs font-bold uppercase tracking-[.16em] text-peach">Booking {summary.booking.status.toLowerCase()}</p><h1 className="mt-2 text-3xl tracking-tight sm:text-4xl">You’re all set, {summary.booking.passenger_name.split(' ')[0]}.</h1><p className="mt-3 text-sm">Your booking has been retrieved from the service. Keep the reference handy.</p></section>
    {error && <Alert tone="info" className="mb-4">{error}</Alert>}
    <div className="printable"><BookingSummaryCard summary={summary} /></div>
    <div className="mt-5 flex flex-wrap justify-center gap-3 print:hidden"><Button variant="secondary" onClick={copyReference}><Clipboard size={16} />{copied ? 'Copied' : 'Copy PNR'}</Button><Button variant="secondary" onClick={() => window.print()}><Printer size={16} />Print / save as PDF</Button><Link to="/bookings" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-blue hover:bg-sky">Retrieve booking <ArrowRight size={16} /></Link></div>
  </main>;
}
