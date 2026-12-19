"""Render AUVORA ticket documents from a completed booking snapshot."""
from dataclasses import dataclass
from html import escape
from io import BytesIO
from xml.sax.saxutils import escape as xml_escape


@dataclass(frozen=True)
class TicketPassenger:
    name: str
    seat: str
    details: str = ""


@dataclass(frozen=True)
class TicketSnapshot:
    pnr: str
    status: str
    operator: str
    bus_name: str
    bus_type: str
    origin: str
    destination: str
    travel_date: str
    departure: str
    arrival: str
    boarding: str
    dropping: str
    passengers: tuple[TicketPassenger, ...]
    total_fare_inr: int
    support: str
    cancellation_policy: str
    fare_breakdown: str = ""
    contact: str = ""
    demo_label: str = ""


def confirmation_subject(ticket: TicketSnapshot) -> str:
    return f"Your AUVORA Bus Ticket – Booking Confirmed | PNR: {ticket.pnr}"


def confirmation_html(ticket: TicketSnapshot, logo_url: str = "") -> str:
    """Render a standalone email; logo_url may point to the deployed brand mark."""
    def e(value: object) -> str:
        return escape(str(value), quote=True)

    logo = (
        f'<img src="{e(logo_url)}" width="40" height="30" alt="AUVORA" '
        'style="vertical-align:middle;border:0;"> '
        if logo_url else ""
    )
    rows = [
        ("Booking reference", ticket.pnr), ("Status", ticket.status),
        ("Bus service", f"{ticket.operator} · {ticket.bus_name} · {ticket.bus_type}"),
        ("Journey", f"{ticket.origin} → {ticket.destination}"),
        ("Travel date", ticket.travel_date),
        ("Departure / arrival", f"{ticket.departure} / {ticket.arrival}"),
        ("Boarding point", ticket.boarding), ("Dropping point", ticket.dropping),
        ("Passengers and seats", "; ".join(
            f"{p.name} · {p.seat}" + (f" · {p.details}" if p.details else "")
            for p in ticket.passengers
        )),
        ("Total fare", f"INR {ticket.total_fare_inr:,}"),
    ]
    if ticket.fare_breakdown:
        rows.insert(-1, ("Fare breakdown", ticket.fare_breakdown))
    if ticket.demo_label:
        rows.insert(0, ("Inventory", ticket.demo_label))
    cells = "".join(
        '<tr><td style="padding:10px 0;border-bottom:1px solid #ead8d0;'
        'color:#705863;font-size:13px;vertical-align:top;width:38%;">'
        f'{e(label)}</td><td style="padding:10px 0;border-bottom:1px solid #ead8d0;'
        f'color:#321329;font-size:15px;font-weight:600;">{e(value)}</td></tr>'
        for label, value in rows
    )
    return (
        '<!doctype html><html><body style="margin:0;background:#fff7f0;'
        'font-family:Arial,sans-serif;">'
        '<table role="presentation" width="100%" cellspacing="0" cellpadding="0">'
        '<tr><td align="center" style="padding:20px 12px;">'
        '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" '
        'style="max-width:600px;background:#fffaf6;border:1px solid #e6cfc4;'
        'border-radius:14px;overflow:hidden;">'
        '<tr><td style="padding:20px 24px;background:#321329;color:#fff5eb;'
        f'font-size:23px;font-weight:bold;letter-spacing:2px;">{logo}AUVORA</td></tr>'
        '<tr><td style="padding:24px;">'
        '<p style="margin:0 0 8px;color:#a83250;font-size:12px;letter-spacing:2px;">'
        'YOUR JOURNEY</p><h1 style="margin:0 0 12px;color:#321329;'
        'font-family:Georgia,serif;font-size:28px;">Booking confirmed</h1>'
        '<p style="color:#52434a;line-height:1.5;">Your bus ticket is confirmed. '
        'Keep this email for your journey.</p>'
        f'<table role="presentation" width="100%" cellspacing="0" cellpadding="0">{cells}</table>'
        f'<p style="color:#52434a;font-size:13px;line-height:1.5;">Support: {e(ticket.support)}</p>'
        '</td></tr></table></td></tr></table></body></html>'
    )


def render_ticket_pdf(ticket: TicketSnapshot) -> bytes:
    """Return a printable, paginated PDF without writing passenger data to disk."""
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_RIGHT
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        Flowable,
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    plum = colors.HexColor("#321329")
    rose = colors.HexColor("#a83250")
    cream = colors.HexColor("#fff5eb")
    ink = colors.HexColor("#30212a")
    muted = colors.HexColor("#705863")
    line = colors.HexColor("#e6cfc4")
    output = BytesIO()
    doc = SimpleDocTemplate(
        output, pagesize=(210 * mm, 297 * mm), rightMargin=18 * mm,
        leftMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
        title=f"AUVORA ticket {ticket.pnr}", author="AUVORA",
    )
    normal = ParagraphStyle("normal", fontName="Helvetica", fontSize=10,
                            leading=15, textColor=ink, wordWrap="CJK")
    label = ParagraphStyle("label", parent=normal, fontName="Helvetica-Bold",
                           fontSize=8, textColor=muted, leading=12)
    heading = ParagraphStyle("heading", parent=normal, fontName="Helvetica-Bold",
                             fontSize=15, leading=19, textColor=plum)
    brand = ParagraphStyle("brand", parent=heading, textColor=cream, fontSize=20)
    right = ParagraphStyle("right", parent=brand, alignment=TA_RIGHT, fontSize=10)

    def p(value: object, style=normal):
        return Paragraph(xml_escape(str(value)), style)

    def section(title: str, rows: list[tuple[str, object]]):
        data = [[p(k.upper(), label), p(v)] for k, v in rows]
        table = Table(data, colWidths=[42 * mm, 132 * mm], hAlign="LEFT")
        table.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LINEBELOW", (0, 0), (-1, -1), .4, line),
            ("TOPPADDING", (0, 0), (-1, -1), 7),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ]))
        return [Spacer(1, 5 * mm), p(title, heading), Spacer(1, 2 * mm), table]

    class BrandMark(Flowable):
        width = 32
        height = 24

        def draw(self):
            c = self.canv
            c.saveState()
            c.translate(0, self.height)
            c.scale(self.width / 100, -self.height / 74)
            c.setFillColor(colors.HexColor("#f49a75"))
            for points in [
                [(33, 39), (54, 3), (65, 3), (84, 39), (68, 36), (59, 16), (46, 38)],
                [(67, 46), (80, 40), (98, 71), (64, 71)],
            ]:
                path = c.beginPath()
                path.moveTo(*points[0])
                for point in points[1:]:
                    path.lineTo(*point)
                path.close()
                c.drawPath(path, fill=1, stroke=0)
            path = c.beginPath()
            path.moveTo(1, 71)
            path.curveTo(20, 42, 52, 33, 100, 38)
            path.curveTo(59, 35, 30, 48, 15, 71)
            path.close()
            c.drawPath(path, fill=1, stroke=0)
            c.restoreState()

    header = Table([[BrandMark(), p("AUVORA", brand), p("BUS E-TICKET", right)]],
                   colWidths=[23 * mm, 72 * mm, 79 * mm])
    header.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), plum),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 15),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 15),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("RIGHTPADDING", (0, 0), (-1, -1), 12),
    ]))
    pnr_style = ParagraphStyle("pnr", parent=heading, fontSize=21, textColor=rose)
    story = [header, Spacer(1, 5 * mm), p("BOOKING REFERENCE", label),
             p(ticket.pnr, pnr_style), p(f"Status: {ticket.status}")]
    if ticket.demo_label:
        story.append(p(ticket.demo_label))
    story += section("Journey details", [
        ("Route", f"{ticket.origin} to {ticket.destination}"),
        ("Travel date", ticket.travel_date), ("Departure", ticket.departure),
        ("Arrival", ticket.arrival), ("Boarding point", ticket.boarding),
        ("Dropping point", ticket.dropping), ("Operator", ticket.operator),
        ("Bus", f"{ticket.bus_name} · {ticket.bus_type}"),
    ])
    story += section("Passengers and seats", [
        (f"Seat {passenger.seat}", passenger.name + (
            f" · {passenger.details}" if passenger.details else ""
        )) for passenger in ticket.passengers
    ])
    if ticket.contact:
        story += section("Booking contact", [("Email", ticket.contact)])
    fare_rows = [("Total fare", f"INR {ticket.total_fare_inr:,}")]
    if ticket.fare_breakdown:
        fare_rows.insert(0, ("Fare breakdown", ticket.fare_breakdown))
    story += section("Payment details", fare_rows)
    story += [Spacer(1, 5 * mm), p("Travel information", heading),
              p("Carry this ticket and arrive at the boarding point before departure."),
              p(ticket.cancellation_policy), p(f"Support: {ticket.support}")]

    def footer(canvas, document):
        canvas.saveState()
        canvas.setFillColor(muted)
        canvas.setFont("Helvetica", 8)
        canvas.drawString(18 * mm, 9 * mm, "AUVORA · Your journey, your way.")
        canvas.drawRightString(192 * mm, 9 * mm, f"Page {document.page}")
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()
