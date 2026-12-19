import { useEffect, useState } from 'react';
import { CircleUserRound, Menu, X } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { Brand } from './Brand';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

const navClass = (isActive: boolean, overHero: boolean) => `rounded-xl font-medium transition ${overHero ? 'px-4 py-3 text-base lg:px-5 lg:py-2.5 lg:text-[19px]' : 'px-3 py-2 text-sm'} ${isActive ? 'bg-terracotta font-semibold text-white' : 'text-white/85 hover:bg-white/10 hover:text-white'}`;

export function Header({ overHero = false }: { overHero?: boolean }) {
  const { account, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const firstName = account?.full_name.trim().split(/\s+/)[0];
  const close = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return <header className={overHero ? 'absolute inset-x-0 top-0 z-40 border-0 bg-transparent text-white' : 'sticky top-0 z-40 border-b border-slate-blue bg-navy text-white shadow-[0_4px_18px_rgba(41,19,35,.12)]'}>
      <div className={overHero ? 'mx-auto flex h-[72px] max-w-[1580px] items-center justify-between gap-4 px-4 sm:px-6 lg:h-[104px] lg:px-6' : 'mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8'}>
      <Brand onClick={close} dark large={overHero} />
      <nav className={`hidden items-center md:flex ${overHero ? 'gap-3 lg:gap-4' : 'gap-1'}`} aria-label="Main navigation">
        <NavLink to="/" end className={({ isActive }) => navClass(isActive, overHero)}>Home</NavLink>
        <NavLink to="/search" className={({ isActive }) => navClass(isActive, overHero)}>Bus tickets</NavLink>
        <NavLink to="/bookings" className={({ isActive }) => navClass(isActive, overHero)}>Manage booking</NavLink>
        <NavLink to="/about" className={({ isActive }) => navClass(isActive, overHero)}>About</NavLink>
        <NavLink to="/contact" className={({ isActive }) => navClass(isActive, overHero)}>Help</NavLink>
      </nav>
      <div className="hidden items-center gap-2 md:flex">{!loading && (account ? <><Link to="/account" aria-label={`Open ${account.full_name}'s account`} className={`inline-flex items-center gap-2 rounded-xl bg-terracotta font-semibold text-white shadow-sm transition duration-200 hover:-translate-y-px hover:bg-terracotta-700 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-terracotta/30 ${overHero ? 'min-h-[52px] px-4 text-base' : 'min-h-11 px-4 text-sm'}`}><CircleUserRound size={overHero ? 20 : 18} strokeWidth={1.9} /><span>{firstName || 'My account'}</span></Link><button type="button" onClick={() => void logout().then(() => navigate('/'))} className={`rounded-md font-medium text-white/85 transition hover:bg-white/5 hover:text-white ${overHero ? 'px-4 py-3 text-base' : 'px-3 py-2 text-sm'}`}>Sign out</button></> : <Link to="/sign-in" className={`inline-flex items-center gap-2 rounded-xl bg-terracotta font-semibold text-white shadow-sm transition duration-200 hover:-translate-y-px hover:bg-terracotta-700 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-terracotta/30 ${overHero ? 'min-h-[52px] px-4 text-base' : 'min-h-11 px-4 text-sm'}`}><CircleUserRound size={overHero ? 20 : 18} strokeWidth={1.9} />Log in</Link>)}</div>
      <button type="button" className={`grid size-10 shrink-0 place-items-center rounded-md border border-white/20 text-white transition hover:bg-white/10 md:hidden ${overHero ? 'absolute right-4 top-4' : ''}`} aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={21} /> : <Menu size={21} />}</button>
    </div>
    {open && <nav className="border-t border-slate-blue bg-dark-navy px-4 py-3 shadow-card md:hidden" aria-label="Mobile navigation"><div className="mx-auto grid max-w-7xl gap-1">
      <NavLink onClick={close} to="/" end className={({ isActive }) => navClass(isActive, overHero)}>Home</NavLink>
      <NavLink onClick={close} to="/search" className={({ isActive }) => navClass(isActive, overHero)}>Bus tickets</NavLink>
      <NavLink onClick={close} to="/bookings" className={({ isActive }) => navClass(isActive, overHero)}>Manage booking</NavLink>
      <NavLink onClick={close} to="/about" className={({ isActive }) => navClass(isActive, overHero)}>About</NavLink>
      <NavLink onClick={close} to="/contact" className={({ isActive }) => navClass(isActive, overHero)}>Help</NavLink>
      {!loading && (account ? <><NavLink onClick={close} to="/account" className={({ isActive }) => navClass(isActive, overHero)}><CircleUserRound className="mr-2 inline" size={17} />{firstName || 'My account'}</NavLink><NavLink onClick={() => { close(); void logout().then(() => navigate('/')); }} to="/" className={({ isActive }) => navClass(isActive, overHero)}>Sign out</NavLink></> : <NavLink onClick={close} to="/sign-in" className={({ isActive }) => navClass(isActive, overHero)}>Log in</NavLink>)}
    </div></nav>}
  </header>;
}
