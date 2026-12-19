from app.ticket_documents import (
    TicketPassenger,
    TicketSnapshot,
    confirmation_html,
    confirmation_subject,
    render_ticket_pdf,
)


def sample_ticket():
    return TicketSnapshot(
        pnr="BUS-EXAMPLE", status="CONFIRMED", operator="Auvora Demo Transit",
        bus_name="Mountain Express", bus_type="AC Seater", origin="Delhi",
        destination="Jaipur", travel_date="21 Dec 2026", departure="07:00",
        arrival="13:00", boarding="Delhi Stand", dropping="Jaipur Stand",
        passengers=(TicketPassenger("Alex & Sam", "A1"),
                    TicketPassenger("Taylor", "A2")),
        total_fare_inr=1120, support="AUVORA Help & Support",
        cancellation_policy="Refer to your booking terms for cancellation.",
    )


def test_confirmation_document_contains_journey_and_passengers():
    ticket = sample_ticket()
    html = confirmation_html(ticket)
    assert ticket.pnr in confirmation_subject(ticket)
    for value in ("Delhi", "Jaipur", "A1", "A2", "INR 1,120"):
        assert value in html
    assert "Alex &amp; Sam" in html


def test_pdf_is_generated_in_memory():
    pdf = render_ticket_pdf(sample_ticket())
    assert pdf.startswith(b"%PDF-")
    assert len(pdf) > 1000
