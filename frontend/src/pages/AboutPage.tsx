import { Armchair, ArrowRight, CalendarDays, Database, ShieldCheck, TicketCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { apiClient } from '../services/apiClient';

const features = [
  { icon: CalendarDays, title: 'Find a service', detail: 'Compare route schedules, departure times, sample fares and current seat availability.' },
  { icon: Armchair, title: 'Choose your seat', detail: 'Review the seat map and confirm availability before placing a reservation.' },
  { icon: TicketCheck, title: 'Keep your plans close', detail: 'Return to your booking with its reference, or keep it together in your passenger account.' },
  { icon: ShieldCheck, title: 'Clear booking details', detail: 'Review your itinerary and passenger information after the booking service confirms it.' },
];

export function AboutPage() {
  const [catalogue, setCatalogue] = useState<{ name: string; notice: string }[]>([]);
  useEffect(() => {
    let mounted = true;
    void apiClient.get<{ name: string; notice: string }[]>('/operators/catalogue')
      .then(({ data }) => { if (mounted) setCatalogue(data); })
      .catch(() => { /* The reference catalogue is optional when the API is unavailable. */ });
    return () => { mounted = false; };
  }, []);
  return <main className="page-shell page-shell-wide">
    <section className="about-hero">
      <div className="about-hero-copy"><p className="page-eyebrow page-eyebrow-light">A little about AUVORA</p><h1>A better way<br /><em>to get there.</em></h1><p>Thoughtfully chosen routes, clear trip details and a calmer way to plan your next bus journey.</p><Link to="/search" className="premium-link-button">Explore bus tickets <ArrowRight size={17} /></Link></div>
      <div className="about-hero-note"><span>AUVORA</span><span>Travel, considered.</span></div>
    </section>
    <section className="about-intro"><div><p className="page-eyebrow">How it works</p><h2>A simpler journey from search to seat.</h2></div><p>AUVORA brings trip search, seat selection and reservation details into one focused experience. Route and booking information is supplied by the booking service, so you can review the details before you continue.</p></section>
    <section className="about-feature-grid" aria-label="Booking features">{features.map(({ icon: Icon, title, detail }, index) => <article key={title} className="about-feature"><span className="about-feature-index">0{index + 1}</span><span className="about-feature-icon"><Icon size={20} strokeWidth={1.8} /></span><h3>{title}</h3><p>{detail}</p></article>)}</section>
    <aside className="notice-panel"><Database size={20} /><div><h2>About the schedules shown</h2><p>Operators, vehicles, schedules and fares are simulated examples. Distances and journey times are approximate; fares are not live quotes or guaranteed prices. AUVORA is not affiliated with a real transport operator and does not process payments.</p></div></aside>
    {catalogue.length > 0 && <section id="operator-catalogue" className="notice-panel"><Database size={20} /><div><h2>Demo operator catalogue</h2><p>These names appear on simulated trips only. AUVORA does not verify schedules or claim partnerships with these operators.</p><ul className="mt-3 flex flex-wrap gap-2">{catalogue.map(item => <li key={item.name} className="rounded-full border border-line px-3 py-1 text-sm">{item.name}</li>)}</ul></div></section>}
  </main>;
}
