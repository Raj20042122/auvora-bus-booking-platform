import { useEffect, useState } from 'react';
import { Menu, TicketCheck, X } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { Brand } from './Brand';

const navClass = ({ isActive }: { isActive: boolean }) => `rounded-md px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-sky font-semibold text-blue' : 'text-slate-700 hover:bg-canvas hover:text-blue'}`;

export function Header() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return <header className="sticky top-0 z-40 border-b border-line bg-white">
    <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
      <Brand onClick={close} />
      <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
        <NavLink to="/" end className={navClass}>Home</NavLink>
        <NavLink to="/search" className={navClass}>Bus tickets</NavLink>
        <NavLink to="/bookings" className={navClass}>Manage booking</NavLink>
        <NavLink to="/about" className={navClass}>About</NavLink>
        <NavLink to="/contact" className={navClass}>Help</NavLink>
      </nav>
      <div className="hidden md:block"><Link to="/bookings" className="inline-flex min-h-10 items-center gap-2 rounded-md bg-blue px-4 text-sm font-semibold text-white transition hover:bg-blue-700"><TicketCheck size={17} />My bookings</Link></div>
      <button type="button" className="grid size-10 place-items-center rounded-md border border-line text-navy md:hidden" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={21} /> : <Menu size={21} />}</button>
    </div>
    {open && <nav className="border-t border-line bg-white px-4 py-3 shadow-card md:hidden" aria-label="Mobile navigation"><div className="mx-auto grid max-w-7xl gap-1">
      <NavLink onClick={close} to="/" end className={navClass}>Home</NavLink>
      <NavLink onClick={close} to="/search" className={navClass}>Bus tickets</NavLink>
      <NavLink onClick={close} to="/bookings" className={navClass}>Manage booking</NavLink>
      <NavLink onClick={close} to="/about" className={navClass}>About</NavLink>
      <NavLink onClick={close} to="/contact" className={navClass}>Help</NavLink>
    </div></nav>}
  </header>;
}
