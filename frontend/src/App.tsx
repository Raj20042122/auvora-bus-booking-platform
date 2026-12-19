import { Route, Routes } from 'react-router-dom';
import { SiteLayout } from './components/layout/SiteLayout';
import { AboutPage } from './pages/AboutPage';
import { AdminPage } from './pages/AdminPage';
import { BookingConfirmationPage } from './pages/BookingConfirmationPage';
import { BookingsPage } from './pages/BookingsPage';
import { ContactPage } from './pages/ContactPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SearchPage } from './pages/SearchPage';
import { SeatBookingPage } from './pages/SeatBookingPage';

export function App() {
  return <Routes><Route element={<SiteLayout />}>
    <Route index element={<HomePage />} />
    <Route path="search" element={<SearchPage />} />
    <Route path="booking/:tripId" element={<SeatBookingPage />} />
    <Route path="confirmation/:pnr" element={<BookingConfirmationPage />} />
    <Route path="bookings" element={<BookingsPage />} />
    <Route path="about" element={<AboutPage />} />
    <Route path="contact" element={<ContactPage />} />
    <Route path="admin" element={<AdminPage />} />
    <Route path="*" element={<NotFoundPage />} />
  </Route></Routes>;
}
