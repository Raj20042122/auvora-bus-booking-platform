import { ArrowRight, CircleHelp, FileQuestion, Headset, TicketCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export function ContactPage() {
  return <main className="page-shell page-shell-wide">
    <section className="support-hero"><div><p className="page-eyebrow page-eyebrow-light">Help &amp; support</p><h1>Good journeys start<br />with <em>clear answers.</em></h1><p>Manage a reservation or find quick guidance for using AUVORA.</p></div><span className="support-hero-mark"><Headset size={38} strokeWidth={1.35} /></span></section>
    <div className="support-grid">
      <section className="support-booking-card"><span className="support-icon"><TicketCheck size={21} /></span><p className="page-eyebrow">Need your itinerary?</p><h2>Find or manage a booking</h2><p>Retrieve a reservation with the PNR and email address or phone number used when booking. You can review its details and request cancellation when available.</p><Link to="/bookings" className="premium-link-button">Manage a booking <ArrowRight size={17} /></Link></section>
      <section className="support-faq"><div className="support-faq-heading"><span className="support-icon"><CircleHelp size={21} /></span><div><p className="page-eyebrow">Common questions</p><h2>Quick answers</h2></div></div>
        <details open><summary><FileQuestion size={17} />What do I need to retrieve a booking?</summary><p>Enter the PNR exactly as shown in your confirmation and the email address or phone number used for that reservation.</p></details>
        <details><summary><TicketCheck size={17} />Can I cancel my reservation?</summary><p>Confirmed reservations can be cancelled through Manage booking. The service updates the booking and releases the seats; it does not process refunds.</p></details>
        <details><summary><CircleHelp size={17} />Where can I get more help?</summary><p>This project does not currently have a separate customer-support contact channel. Use the booking details and guidance available in the app.</p></details>
      </section>
    </div>
  </main>;
}
