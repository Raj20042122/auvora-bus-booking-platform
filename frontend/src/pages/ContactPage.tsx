import { useState } from 'react';
import { ArrowRight, ChevronRight, CircleHelp, FileQuestion, Headset, TicketCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const faqs = [
  {
    icon: FileQuestion,
    question: 'What do I need to retrieve a booking?',
    answer: 'Enter the PNR exactly as shown in your confirmation and the email address or phone number used for that reservation.',
  },
  {
    icon: TicketCheck,
    question: 'Can I cancel my reservation?',
    answer: 'Confirmed reservations can be cancelled through Manage booking. The service updates the booking and releases the seats; it does not process refunds.',
  },
  {
    icon: CircleHelp,
    question: 'Where can I get more help?',
    answer: 'This project does not currently have a separate customer-support contact channel. Use the booking details and guidance available in the app.',
  },
];

export function ContactPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return <>
    <section className="support-hero">
      <div className="support-hero-art" aria-hidden="true">
        <img src="/images/auvora-support-coach.webp" alt="" />
      </div>
      <div className="support-hero-inner">
        <div className="support-hero-content">
          <p className="support-hero-eyebrow"><i aria-hidden="true" />Help &amp; support</p>
          <h1>Good journeys start<br />with <em>clear answers.</em></h1>
          <p className="support-hero-sub">Manage a reservation, check cancellation rules, or find quick guidance for using AUVORA.</p>
          <div className="support-hero-actions">
            <Link to="/bookings" className="support-hero-primary">Manage a booking <ChevronRight size={16} strokeWidth={2.4} /></Link>
            <a href="#support-faq" className="support-hero-secondary">Browse FAQs <ChevronRight size={16} strokeWidth={2.2} /></a>
          </div>
        </div>
      </div>
      <span className="support-hero-mark" aria-hidden="true"><Headset size={36} strokeWidth={1.35} /></span>
    </section>
    <main className="page-shell page-shell-wide support-page-main">
    <div className="support-grid">
      <section className="support-booking-card"><span className="support-icon"><TicketCheck size={21} /></span><p className="page-eyebrow">Need your itinerary?</p><h2>Find or manage a booking</h2><p>Retrieve a reservation with the PNR and email address or phone number used when booking. You can review its details and request cancellation when available.</p><Link to="/bookings" className="premium-link-button">Manage a booking <ArrowRight size={17} /></Link></section>
      <section id="support-faq" className="support-faq scroll-mt-24"><div className="support-faq-heading"><span className="support-icon"><CircleHelp size={21} /></span><div><p className="page-eyebrow">Common questions</p><h2>Quick answers</h2></div></div>
        {faqs.map(({ icon: Icon, question, answer }, index) => (
          <details key={question} open={openIndex === index}>
            <summary
              onClick={(event) => {
                event.preventDefault();
                setOpenIndex((current) => (current === index ? null : index));
              }}
            >
              <Icon size={17} />
              {question}
            </summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
    </div>
  </main>
  </>;
}
