import { ArrowUpRight, CircleHelp, Headset } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Brand } from './Brand';

export function Footer() {
  return <footer className="mt-16 border-t border-slate-blue bg-navy text-cream">
    <div className="mx-auto grid max-w-7xl gap-9 px-4 py-10 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr] lg:px-8">
      <div><Brand compact dark /><p className="mt-3 max-w-sm text-sm leading-6 text-white/65">Search intercity bus services, choose seats and keep your booking details together.</p></div>
      <div><h2 className="text-xs font-bold uppercase tracking-[.14em] text-terracotta">Explore</h2><div className="mt-4 grid gap-3 text-sm text-white/75"><Link className="transition hover:text-terracotta" to="/search">Bus tickets</Link><Link className="transition hover:text-terracotta" to="/bookings">Manage booking</Link><Link className="transition hover:text-terracotta" to="/about">About AUVORA</Link><Link className="transition hover:text-terracotta" to="/contact">Help and support</Link></div></div>
      <div><h2 className="text-xs font-bold uppercase tracking-[.14em] text-terracotta">Booking help</h2><p className="mt-4 text-sm leading-6 text-white/65">Retrieve a reservation with its PNR and the email address or phone used to book.</p><Link className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-terracotta transition hover:text-white" to="/contact"><Headset size={16} /> Help and support <ArrowUpRight size={14} /></Link><Link className="mt-3 flex items-center gap-2 text-sm font-semibold text-white/85 transition hover:text-terracotta" to="/bookings"><CircleHelp size={15} /> Find a booking</Link></div>
    </div>
    <div className="border-t border-white/10"><div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-white/50 sm:px-6 md:flex-row md:justify-between lg:px-8"><span>© {new Date().getFullYear()} AUVORA · YOUR JOURNEY, YOUR WAY.</span><span>Sample schedules and fares are simulated. AUVORA is not affiliated with real operators.</span></div></div>
  </footer>;
}
