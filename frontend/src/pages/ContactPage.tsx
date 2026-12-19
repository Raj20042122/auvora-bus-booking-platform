import { ArrowRight, CircleHelp, TicketCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export function ContactPage() {
  return <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
    <span className="grid size-12 place-items-center rounded-xl bg-sky text-blue"><CircleHelp size={23} /></span>
    <p className="mt-5 text-xs font-bold uppercase tracking-[.15em] text-blue">Contact & support</p><h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">How can we help?</h1>
    <p className="mt-4 text-sm leading-7 text-muted">This project currently has no customer-support contact channel connected to the booking service. For an existing reservation, you can retrieve its details with the PNR and request cancellation from the booking page.</p>
    <Link to="/bookings" className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue px-5 text-sm font-semibold text-white hover:bg-blue-700"><TicketCheck size={17} /> Manage a booking <ArrowRight size={16} /></Link>
    <div className="mt-10 rounded-2xl border border-line bg-white p-5 shadow-card"><h2 className="font-display font-bold text-navy">Can’t find a booking?</h2><p className="mt-2 text-sm leading-6 text-muted">Check that the PNR is entered as shown in the confirmation. If it still cannot be retrieved, no additional support endpoint is configured in this application.</p></div>
  </div>;
}
