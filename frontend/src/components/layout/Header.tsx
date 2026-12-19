import { useEffect, useRef, useState } from 'react';
import { ChevronDown, CircleUserRound, Menu, X } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Brand } from './Brand';
import { useAuth } from '../../contexts/AuthContext';

const navClass = (isActive: boolean, overHero: boolean) => `rounded-xl font-medium transition ${overHero ? 'px-4 py-3 text-base lg:px-5 lg:py-2.5 lg:text-[19px]' : 'px-3 py-2 text-sm'} ${isActive ? 'bg-terracotta font-semibold text-white' : 'text-white/85 hover:bg-white/10 hover:text-white'}`;

export function Header({ overHero = false }: { overHero?: boolean }) {
  const { account, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const firstName = account?.full_name.trim().split(/\s+/)[0];
  const close = () => { setOpen(false); setProfileOpen(false); };

  useEffect(() => {
    if (!open && !profileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (profileOpen && event.target instanceof Node && !profileRef.current?.contains(event.target)) setProfileOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, profileOpen]);

  async function signOut() {
    close();
    await logout();
    navigate('/');
  }

  return <header className={overHero ? 'absolute inset-x-0 top-0 z-40 border-0 bg-transparent text-white' : 'sticky top-0 z-40 border-b border-slate-blue bg-navy text-white shadow-[0_4px_18px_rgba(41,19,35,.12)]'}>
    <div className={overHero ? 'mx-auto flex h-[72px] max-w-none items-center justify-between gap-4 px-4 sm:px-6 lg:h-[104px] lg:px-12' : 'mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8'}>
      <Brand onClick={close} dark large={overHero} />
      <nav className={`hidden items-center md:flex ${overHero ? 'gap-3 lg:gap-4' : 'gap-1'}`} aria-label="Main navigation">
        <NavLink to="/" end className={({ isActive }) => navClass(isActive, overHero)}>Home</NavLink>
        <NavLink to="/bookings" className={({ isActive }) => navClass(isActive, overHero)}>My Bookings</NavLink>
        <NavLink to="/about" className={({ isActive }) => navClass(isActive, overHero)}>About Us</NavLink>
        <NavLink to="/contact" className={({ isActive }) => navClass(isActive, overHero)}>Help &amp; Support</NavLink>
      </nav>
      <div className="hidden items-center gap-2 md:flex">
        {!loading && (account ? <div className="relative" ref={profileRef}>
          <button type="button" aria-haspopup="menu" aria-expanded={profileOpen} onClick={() => setProfileOpen((value) => !value)} className={`inline-flex min-h-11 items-center gap-2 rounded-xl bg-terracotta px-4 font-semibold text-white shadow-sm transition hover:-translate-y-px hover:bg-terracotta-700 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-terracotta/30 ${overHero ? 'min-h-[52px] text-base' : 'text-sm'}`}>
            <CircleUserRound size={overHero ? 20 : 18} strokeWidth={1.9} /><span>{firstName || 'My profile'}</span><ChevronDown size={15} className={`transition-transform ${profileOpen ? 'rotate-180' : ''}`} />
          </button>
          {profileOpen && <div className="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-white py-1 text-ink shadow-pop" role="menu">
            <div className="border-b border-line px-4 py-3"><p className="truncate text-sm font-semibold text-navy">{account.full_name}</p><p className="truncate text-xs text-muted">{account.email}</p></div>
            <Link role="menuitem" onClick={close} to="/account" className="block px-4 py-2.5 text-sm hover:bg-canvas">My profile</Link>
            <Link role="menuitem" onClick={close} to="/bookings" className="block px-4 py-2.5 text-sm hover:bg-canvas">My Bookings</Link>
            <button role="menuitem" type="button" onClick={() => void signOut()} className="w-full border-t border-line px-4 py-2.5 text-left text-sm text-muted hover:bg-canvas hover:text-danger">Sign out</button>
          </div>}
        </div> : <Link to="/sign-in" className={`inline-flex items-center gap-2 rounded-xl bg-terracotta font-semibold text-white shadow-sm transition duration-200 hover:-translate-y-px hover:bg-terracotta-700 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-terracotta/30 ${overHero ? 'min-h-[52px] px-4 text-base' : 'min-h-11 px-4 text-sm'}`}><CircleUserRound size={overHero ? 20 : 18} strokeWidth={1.9} />Log in</Link>)}
      </div>
      <button type="button" className={`grid size-10 shrink-0 place-items-center rounded-md border border-white/20 text-white transition hover:bg-white/10 md:hidden ${overHero ? 'absolute right-4 top-4' : ''}`} aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={21} /> : <Menu size={21} />}</button>
    </div>
    {open && <nav className="border-t border-slate-blue bg-dark-navy px-4 py-3 shadow-card md:hidden" aria-label="Mobile navigation"><div className="mx-auto grid max-w-7xl gap-1">
      <NavLink onClick={close} to="/" end className={({ isActive }) => navClass(isActive, overHero)}>Home</NavLink>
      <NavLink onClick={close} to="/bookings" className={({ isActive }) => navClass(isActive, overHero)}>My Bookings</NavLink>
      <NavLink onClick={close} to="/about" className={({ isActive }) => navClass(isActive, overHero)}>About Us</NavLink>
      <NavLink onClick={close} to="/contact" className={({ isActive }) => navClass(isActive, overHero)}>Help &amp; Support</NavLink>
      {!loading && (account ? <><NavLink onClick={close} to="/account" className={({ isActive }) => navClass(isActive, overHero)}><CircleUserRound className="mr-2 inline" size={17} />My profile</NavLink><button type="button" onClick={() => void signOut()} className="rounded-xl px-3 py-2 text-left text-sm font-medium text-white/85 hover:bg-white/10">Sign out</button></> : <NavLink onClick={close} to="/sign-in" className={({ isActive }) => navClass(isActive, overHero)}>Log in</NavLink>)}
    </div></nav>}
  </header>;
}
