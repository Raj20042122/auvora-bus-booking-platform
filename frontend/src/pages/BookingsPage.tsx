import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Search, TicketCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { BookingSummaryCard } from '../components/booking/BookingSummaryCard';
import { Alert } from '../components/common/Alert';
import { Button } from '../components/common/Button';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Loading } from '../components/common/Loading';
import { apiErrorMessage } from '../services/apiClient';
import { bookingsApi } from '../services/bookings';
import type { BookingSummary } from '../types/api';

const pnrSchema = z.object({ pnr: z.string().trim().min(4, 'Enter your booking reference.').max(30, 'Booking reference is too long.'), contact: z.string().trim().min(5, 'Enter the email or phone number used for the booking.') });
type LookupFields = z.infer<typeof pnrSchema>;

export function BookingsPage() {
  const [summary, setSummary] = useState<BookingSummary>();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [verifiedContact, setVerifiedContact] = useState('');
  const { register, handleSubmit, formState: { errors } } = useForm<LookupFields>({ resolver: zodResolver(pnrSchema), defaultValues: { pnr: '', contact: '' } });

  async function lookup(values: LookupFields) {
    setLoading(true); setError(''); setSuccess(''); setSummary(undefined);
    try { setSummary(await bookingsApi.summary(values.pnr.trim().toUpperCase(), values.contact.trim())); setVerifiedContact(values.contact.trim()); }
    catch (cause) { setError(apiErrorMessage(cause, 'The booking could not be retrieved.')); }
    finally { setLoading(false); }
  }

  async function cancelBooking() {
    if (!summary) return;
    setCancelling(true); setError('');
    try {
      const booking = await bookingsApi.cancel(summary.booking.pnr, verifiedContact);
      setSummary({ ...summary, booking });
      setSuccess('The booking service confirmed that this reservation is cancelled.');
      setCancelOpen(false);
    } catch (cause) { setError(apiErrorMessage(cause, 'Cancellation could not be completed.')); setCancelOpen(false); }
    finally { setCancelling(false); }
  }

  const canCancel = summary?.booking.status.toUpperCase() === 'CONFIRMED';

  return <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
    <header className="mb-7"><span className="grid size-12 place-items-center rounded-xl bg-sky text-blue"><TicketCheck size={23} /></span><p className="mt-5 text-xs font-bold uppercase tracking-[.15em] text-blue">My bookings</p><h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">Find your reservation</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-muted">Enter the PNR and the email address or phone number used for the booking.</p></header>
    <form onSubmit={handleSubmit(lookup)} className="grid gap-3 rounded-2xl border border-line bg-white p-5 shadow-card sm:grid-cols-[1fr_auto] sm:items-end sm:p-6" noValidate>
      <div className="grid gap-3 sm:grid-cols-2"><div><label className="field-label" htmlFor="booking-pnr">Booking reference (PNR)</label><input id="booking-pnr" autoComplete="off" placeholder="e.g. BUS-AB12CD34EF" className="field-control uppercase" {...register('pnr')} />{errors.pnr && <p className="field-error">{errors.pnr.message}</p>}</div><div><label className="field-label" htmlFor="booking-contact">Booking email or phone</label><input id="booking-contact" autoComplete="email" placeholder="name@example.com or 10-digit phone" className="field-control" {...register('contact')} />{errors.contact && <p className="field-error">{errors.contact.message}</p>}</div></div>
      <Button type="submit" disabled={loading} className="w-full sm:w-auto">{loading ? 'Searching…' : <><Search size={17} /> Retrieve booking</>}</Button>
    </form>
    {error && <Alert tone="error" className="mt-5">{error}</Alert>}
    {success && <Alert tone="success" className="mt-5">{success}</Alert>}
    {loading && <Loading label="Retrieving your booking…" />}
    {summary && !loading && <section className="mt-7" aria-live="polite"><BookingSummaryCard summary={summary} />{canCancel ? <div className="mt-4 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="max-w-lg text-xs leading-5 text-muted">Cancellation updates the booking status and releases all seats under this PNR. The booking API does not provide refund processing.</p><Button type="button" variant="danger" size="small" onClick={() => setCancelOpen(true)}>Cancel booking</Button></div> : <p className="mt-4 text-xs font-medium text-muted">This booking is already cancelled.</p>}</section>}
    {cancelOpen && <ConfirmDialog title="Cancel this booking?" description="This will mark the PNR reservation as cancelled and release all its seats. There is no undo action in the booking service." confirmLabel="Cancel booking" busy={cancelling} onConfirm={cancelBooking} onClose={() => setCancelOpen(false)} />}
  </div>;
}
