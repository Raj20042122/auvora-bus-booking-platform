import { Armchair, CalendarDays, Database, ShieldCheck, TicketCheck } from 'lucide-react';

const features = [
  { icon: CalendarDays, title: 'Search bus services', detail: 'Routes, departures, sample fares and current seat counts are loaded from the booking database.' },
  { icon: Armchair, title: 'Choose seats with confidence', detail: 'Seat availability is refreshed and validated again by the booking service.' },
  { icon: TicketCheck, title: 'Manage with a PNR', detail: 'Retrieve a reservation with its PNR and booking contact; cancellations use the booking API.' },
  { icon: ShieldCheck, title: 'Booking confirmed by the service', detail: 'A booking is confirmed only after the backend accepts and saves the reservation.' },
];

export function AboutPage() {
  return <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
    <header className="rounded-lg bg-blue px-6 py-9 text-white sm:px-9 sm:py-11"><p className="text-xs font-bold uppercase tracking-[.14em] text-white/80">About AUVORA</p><h1 className="mt-3 max-w-2xl font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Your Journey, Your Way.</h1><p className="mt-4 max-w-2xl text-sm leading-7 text-white/90 sm:text-base">AUVORA is a bus-booking interface for finding intercity services, selecting seats and managing reservations by PNR.</p></header>
    <section className="mt-9"><h2 className="font-display text-2xl font-bold text-navy">A clear booking experience</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">The website uses route, trip, seat and booking data from its FastAPI service.</p><div className="mt-5 grid gap-3 sm:grid-cols-2">{features.map(({ icon: Icon, title, detail }) => <article key={title} className="rounded-lg border border-line bg-white p-5 shadow-card"><span className="grid size-10 place-items-center rounded-md bg-sky text-blue"><Icon size={19} /></span><h3 className="mt-4 font-semibold text-navy">{title}</h3><p className="mt-2 text-sm leading-6 text-muted">{detail}</p></article>)}</div></section>
    <section className="mt-7 flex gap-4 rounded-lg border border-amber-200 bg-amber-50 p-5 text-amber-950"><Database size={19} className="mt-0.5 shrink-0" /><div><h2 className="font-semibold">Demonstration inventory</h2><p className="mt-1 text-sm leading-6">Operators, vehicles, schedules and fares are simulated examples. Distances and journey times are approximate; fares are not live quotes or guaranteed prices. AUVORA is not affiliated with any real transport operator, and the app does not process payments.</p></div></section>
  </div>;
}
