import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Footer } from './Footer';
import { Header } from './Header';

export function SiteLayout() {
  const { pathname, search } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [pathname, search]);
  const themed = pathname === '/about' || pathname === '/contact';
  return <div className={`site-surface flex min-h-screen flex-col text-ink ${pathname === '/' ? 'home-surface' : ''} ${pathname === '/bookings' ? 'bookings-surface' : ''} ${themed ? 'themed-surface' : ''}`}>
    {pathname !== '/' && <Header />}
    <main className="flex-1"><Outlet /></main>
    <Footer />
  </div>;
}
