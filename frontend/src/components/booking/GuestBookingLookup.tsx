import { useState } from 'react';
import { CircleHelp, Download, Search, TicketCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert } from '../common/Alert';
import { Button } from '../common/Button';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { Loading } from '../common/Loading';
import { BookingSummaryCard } from './BookingSummaryCard';
import { apiErrorMessage } from '../../services/apiClient';
import { bookingsApi } from '../../services/bookings';
import type { BookingSummary } from '../../types/api';

const lookupSchema = z.object({
  pnr: z.string().trim().min(4, 'Enter your booking reference.').max(30, 'Booking reference is too long.'),
  contact: z.string().trim().min(5, 'Enter the email or phone used for the booking.'),
});
type LookupFields = z.infer<typeof lookupSchema>;

export function GuestBookingLookup({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<BookingSummary>();
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<LookupFields>({
    resolver: zodResolver(lookupSchema), defaultValues: { pnr: '', contact: '' },
  });

  async function lookup(values: LookupFields) {
    setBusy(true); setError(''); setNotice(''); setSummary(undefined);
    const pnr = values.pnr.trim().toUpperCase();
    const bookingContact = values.contact.trim();
    try {
      setSummary(await bookingsApi.summary(pnr, bookingContact));
      setContact(bookingContact); setNotice('Booking details verified.');
    } catch (cause) { setError(apiErrorMessage(cause, 'The booking could not be retrieved. Check the PNR and booking contact.')); }
    finally { setBusy(false); }
  }

  function openTicket(pnr: string, print = false) {
    sessionStorage.setItem(`auvora-booking-contact:${pnr}`, contact);
    navigate(`/confirmation/${encodeURIComponent(pnr)}${print ? '?print=1' : ''}`);
  }

  async function cancel() {
    if (!summary) return;
    setCancelBusy(true); setError(''); setNotice('');
    try {
      const booking = await bookingsApi.cancel(summary.booking.pnr, contact);
      setSummary({ ...summary, booking });
      setNotice('The booking service confirmed cancellation. No refund is processed by the current service.');
    } catch (cause) { setError(apiErrorMessage(cause, 'Cancellation could not be completed.')); }
    finally { setCancelBusy(false); setCancelOpen(false); }
  }

  const departure = summary?.trip?.departure_at;
  const departureDate = departure ? new Date(departure.replace(' ', 'T')) : new Date(`${summary?.trip?.travel_date}T23:59:00`);
  const canCancel = summary?.booking.status.toUpperCase() === 'CONFIRMED' && departureDate > new Date();

  return <details className="booking-tools guest-booking-lookup" open={defaultOpen || undefined}>
    <summary>Retrieve a guest booking with PNR</summary>
    <section className="guest-lookup-panel booking-tools-content" aria-labelledby="guest-lookup-title">
      <div className="guest-lookup-heading"><span className="guest-lookup-icon"><Search size={18} /></span><div><p className="page-eyebrow">Guest booking</p><h2 id="guest-lookup-title">Find a booking</h2><p>Retrieve a ticket using its PNR and verified booking contact.</p></div></div>
      <form className="guest-lookup-form" onSubmit={handleSubmit(lookup)} noValidate>
        <div><label className="field-label" htmlFor="guest-lookup-pnr">Booking reference (PNR)</label><input id="guest-lookup-pnr" autoComplete="off" placeholder="e.g. BUS-AB12CD34EF" className="field-control uppercase" {...register('pnr')} />{errors.pnr && <p className="field-error">{errors.pnr.message}</p>}</div>
        <div><label className="field-label" htmlFor="guest-lookup-contact">Booking email or phone</label><input id="guest-lookup-contact" autoComplete="email" placeholder="name@example.com or phone number" className="field-control" {...register('contact')} />{errors.contact && <p className="field-error">{errors.contact.message}</p>}</div>
        <Button type="submit" disabled={busy}><Search size={16} /> {busy ? 'Searching…' : 'Retrieve booking'}</Button>
      </form>
      {error && <Alert tone="error" className="mt-4">{error}</Alert>}
      {notice && <Alert tone="success" className="mt-4">{notice}</Alert>}
      {busy && <div className="mt-5"><Loading label="Verifying and retrieving booking…" /></div>}
      {summary && !busy && <div className="guest-lookup-result"><BookingSummaryCard summary={summary} /><div className="guest-result-actions"><Button variant="secondary" onClick={() => openTicket(summary.booking.pnr)}><TicketCheck size={15} /> View e-ticket</Button><Button variant="secondary" onClick={() => openTicket(summary.booking.pnr, true)}><Download size={15} /> Print / save PDF</Button>{canCancel && <Button variant="danger" onClick={() => setCancelOpen(true)}>Cancel booking</Button>}</div>{summary.booking.status.toUpperCase() === 'CANCELLED' && <p className="mt-3 text-sm font-medium text-muted">This booking is cancelled. Refund processing is not available through the current booking service.</p>}</div>}
      <p className="guest-lookup-privacy"><CircleHelp size={14} /> Your booking information is shown only after the booking service verifies the PNR and contact details.</p>
    </section>
    {cancelOpen && <ConfirmDialog title="Cancel this booking?" description="The booking service will apply its cancellation rules and update the reservation status. The current service does not process refunds." confirmLabel="Cancel booking" busy={cancelBusy} onConfirm={cancel} onClose={() => { if (!cancelBusy) setCancelOpen(false); }} />}
  </details>;
}
