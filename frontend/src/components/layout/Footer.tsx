import { ArrowUpRight, CircleHelp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Brand } from './Brand';

export function Footer() {
  return <footer className="mt-16 border-t border-line bg-white">
    <div className="mx-auto grid max-w-7xl gap-9 px-4 py-10 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr] lg:px-8">
      <div><Brand compact /><p className="mt-3 max-w-sm text-sm leading-6 text-muted">Search intercity bus services, choose seats and keep your booking details together.</p></div>
      <div><h2 className="text-xs font-bold uppercase tracking-[.12em] text-muted">Explore</h2><div className="mt-4 grid gap-3 text-sm text-slate-700"><Link className="hover:text-blue" to="/search">Bus tickets</Link><Link className="hover:text-blue" to="/bookings">Manage booking</Link><Link className="hover:text-blue" to="/about">About AUVORA</Link><Link className="hover:text-blue" to="/contact">Help and support</Link></div></div>
      <div><h2 className="text-xs font-bold uppercase tracking-[.12em] text-muted">Booking help</h2><p className="mt-4 text-sm leading-6 text-muted">Retrieve a reservation with its PNR and the email address or phone used to book.</p><Link className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-blue hover:text-blue-700" to="/bookings"><CircleHelp size={15} /> Find a booking <ArrowUpRight size={14} /></Link></div>
    </div>
    <div className="border-t border-line"><div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-muted sm:px-6 md:flex-row md:justify-between lg:px-8"><span>© {new Date().getFullYear()} AUVORA · YOUR JOURNEY, YOUR WAY.</span><span>Sample schedules and fares are simulated. AUVORA is not affiliated with real operators.</span></div></div>
  </footer>;
}
