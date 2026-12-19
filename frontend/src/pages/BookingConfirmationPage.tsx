import { useEffect, useState } from 'react';
import { ArrowRight, Check, Clipboard, Printer } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Alert } from '../components/common/Alert';
import { Button } from '../components/common/Button';
import { Loading } from '../components/common/Loading';
import { BookingSummaryCard } from '../components/booking/BookingSummaryCard';
import { apiErrorMessage } from '../services/apiClient';
import { bookingsApi } from '../services/bookings';
import type { BookingSummary } from '../types/api';

export function BookingConfirmationPage() {
  const { pnr = '' } = useParams();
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

  async function copyReference() {
    if (!summary) return;
    try { await navigator.clipboard.writeText(summary.booking.pnr); setCopied(true); }
    catch { setError('Clipboard access is unavailable. You can select and copy the reference above.'); }
  }

  if (loading) return <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6"><Loading label="Retrieving your booking confirmation…" /></div>;
  if (error || !summary) return <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6"><Alert tone="error">{error || 'Booking confirmation unavailable.'}<div className="mt-3"><Link to="/bookings" className="font-semibold underline">Look up a booking</Link></div></Alert></div>;

  return <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
    <section className="mb-7 text-center print:hidden"><span className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-100 text-success"><Check size={25} strokeWidth={2.5} /></span><p className="mt-5 text-xs font-bold uppercase tracking-[.16em] text-success">Booking {summary.booking.status.toLowerCase()}</p><h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">You’re all set, {summary.booking.passenger_name.split(' ')[0]}.</h1><p className="mt-3 text-sm text-muted">Your confirmation is retrieved from the booking service. Keep the reference handy.</p></section>
    {error && <Alert tone="info" className="mb-4">{error}</Alert>}
    <div className="printable"><BookingSummaryCard summary={summary} /></div>
    <div className="mt-5 flex flex-wrap justify-center gap-3 print:hidden"><Button variant="secondary" onClick={copyReference}><Clipboard size={16} />{copied ? 'Copied' : 'Copy PNR'}</Button><Button variant="secondary" onClick={() => window.print()}><Printer size={16} />Print / save as PDF</Button><Link to="/bookings" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-blue hover:bg-sky">Retrieve booking <ArrowRight size={16} /></Link></div>
  </div>;
}
