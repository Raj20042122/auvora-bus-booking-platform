"""Branded AUVORA PDF bus ticket generator using ReportLab."""
from __future__ import annotations

import re
from io import BytesIO
from typing import TYPE_CHECKING

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

if TYPE_CHECKING:
    from app.email_service import BookingEmailSnapshot

# AUVORA palette
PLUM = colors.HexColor("#351426")
IVORY = colors.HexColor("#FFF5ED")
CHAMPAGNE = colors.HexColor("#E9B18C")
ROSEWOOD = colors.HexColor("#98536A")
MUTED = colors.HexColor("#6D4756")
BORDER = colors.HexColor("#EAD8CB")
CARD_BG = colors.HexColor("#FFFFFF")


def safe_ticket_filename(pnr: str) -> str:
    """Return a safe PDF attachment filename derived from the PNR."""
    cleaned = re.sub(r"[^A-Za-z0-9_-]", "", pnr or "").upper() or "BOOKING"
    return f"AUVORA-Ticket-{cleaned}.pdf"


def _format_inr(amount: int) -> str:
    return f"INR {amount:,}"


def _fit_text(
    pdf: canvas.Canvas,
    text: str,
    max_width: float,
    font_name: str,
    font_size: float,
) -> str:
    """Truncate text cleanly with an ellipsis when exceeding column width."""
    if pdf.stringWidth(text, font_name, font_size) <= max_width:
        return text
    ellipsis = "..."
    trimmed = text
    while trimmed and (
        pdf.stringWidth(trimmed + ellipsis, font_name, font_size) > max_width
    ):
        trimmed = trimmed[:-1]
    return f"{trimmed}{ellipsis}" if trimmed else ellipsis


def _draw_wrapped_lines(
    pdf: canvas.Canvas,
    text: str,
    x: float,
    y: float,
    max_width: float,
    font_name: str,
    font_size: float,
    line_height: float,
    max_lines: int = 2,
) -> float:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if pdf.stringWidth(candidate, font_name, font_size) <= max_width:
            current = candidate
        else:
            if current:
                lines.append(current)
            current = word
            if len(lines) == max_lines - 1:
                break
    if current and len(lines) < max_lines:
        lines.append(_fit_text(pdf, current, max_width, font_name, font_size))
    pdf.setFont(font_name, font_size)
    cursor_y = y
    for line in lines[:max_lines]:
        pdf.drawString(x, cursor_y, line)
        cursor_y -= line_height
    return cursor_y


def render_booking_ticket_pdf(snapshot: BookingEmailSnapshot) -> bytes:
    """Render a single-page A4 branded PDF ticket from real booking data."""
    buffer = BytesIO()
    width, height = A4
    margin = 16 * mm
    card_w = width - 2 * margin
    pdf = canvas.Canvas(buffer, pagesize=A4)
    pdf.setTitle(f"AUVORA E-Ticket {snapshot.pnr}")
    pdf.setAuthor("AUVORA")

    # Page background
    pdf.setFillColor(IVORY)
    pdf.rect(0, 0, width, height, fill=1, stroke=0)

    # Top header banner
    header_h = 34 * mm
    header_y = height - margin - header_h
    pdf.setFillColor(PLUM)
    pdf.roundRect(margin, header_y, card_w, header_h, 4 * mm, fill=1, stroke=0)
    # Square off bottom edge of header so ribbon joins seamlessly
    pdf.rect(margin, header_y, card_w, 6 * mm, fill=1, stroke=0)

    pdf.setFillColor(CHAMPAGNE)
    pdf.setFont("Helvetica-Bold", 9)
    pdf.drawString(margin + 10 * mm, header_y + header_h - 11 * mm, "AUVORA")
    pdf.setFillColor(IVORY)
    pdf.setFont("Helvetica-Bold", 20)
    pdf.drawString(margin + 10 * mm, header_y + header_h - 21 * mm, "Bus E-Ticket")
    pdf.setFillColor(colors.HexColor("#F3DFD2"))
    pdf.setFont("Helvetica", 9.5)
    pdf.drawString(
        margin + 10 * mm,
        header_y + 7 * mm,
        f"Prepared for {_fit_text(pdf, snapshot.customer_name, 105 * mm, 'Helvetica', 9.5)}",
    )

    # Status pill
    pill_w = 34 * mm
    pill_h = 8 * mm
    pill_x = margin + card_w - pill_w - 10 * mm
    pill_y = header_y + header_h - 17 * mm
    pdf.setFillColor(ROSEWOOD)
    pdf.roundRect(pill_x, pill_y, pill_w, pill_h, 4 * mm, fill=1, stroke=0)
    pdf.setFillColor(IVORY)
    pdf.setFont("Helvetica-Bold", 8.5)
    pdf.drawCentredString(pill_x + pill_w / 2, pill_y + 2.7 * mm, "CONFIRMED")

    # PNR ribbon
    ribbon_h = 13 * mm
    ribbon_y = header_y - ribbon_h
    pdf.setFillColor(ROSEWOOD)
    pdf.rect(margin, ribbon_y, card_w, ribbon_h, fill=1, stroke=0)
    pdf.setFillColor(IVORY)
    pdf.setFont("Helvetica-Bold", 8.5)
    pdf.drawString(margin + 10 * mm, ribbon_y + 4.7 * mm, "BOOKING REFERENCE (PNR)")
    pdf.setFont("Helvetica-Bold", 13)
    pdf.drawRightString(margin + card_w - 10 * mm, ribbon_y + 4.4 * mm, snapshot.pnr)

    # Main white card body
    body_h = 205 * mm
    body_y = ribbon_y - body_h
    pdf.setFillColor(CARD_BG)
    pdf.setStrokeColor(BORDER)
    pdf.setLineWidth(0.8)
    pdf.rect(margin, body_y, card_w, body_h, fill=1, stroke=1)

    inner_x = margin + 10 * mm
    inner_w = card_w - 20 * mm
    cursor_y = ribbon_y - 11 * mm

    # Route summary box
    route_box_h = 27 * mm
    route_box_y = cursor_y - route_box_h
    pdf.setFillColor(IVORY)
    pdf.setStrokeColor(BORDER)
    pdf.roundRect(inner_x, route_box_y, inner_w, route_box_h, 3 * mm, fill=1, stroke=1)

    pdf.setFillColor(ROSEWOOD)
    pdf.setFont("Helvetica-Bold", 7.5)
    pdf.drawString(inner_x + 6 * mm, route_box_y + route_box_h - 6.5 * mm, "JOURNEY ROUTE")

    route_label = f"{snapshot.origin}  ->  {snapshot.destination}"
    pdf.setFillColor(PLUM)
    pdf.setFont("Helvetica-Bold", 16)
    pdf.drawString(
        inner_x + 6 * mm,
        route_box_y + route_box_h - 15 * mm,
        _fit_text(pdf, route_label, inner_w - 12 * mm, "Helvetica-Bold", 16),
    )

    operator_parts = [snapshot.operator_name]
    if snapshot.bus_type:
        operator_parts.append(snapshot.bus_type)
    if snapshot.bus_registration:
        operator_parts.append(snapshot.bus_registration)
    pdf.setFillColor(MUTED)
    pdf.setFont("Helvetica", 9)
    pdf.drawString(
        inner_x + 6 * mm,
        route_box_y + 4.5 * mm,
        _fit_text(pdf, "  ·  ".join(operator_parts), inner_w - 12 * mm, "Helvetica", 9),
    )

    cursor_y = route_box_y - 10 * mm

    # Two-column journey detail grid
    col_gap = 10 * mm
    col_w = (inner_w - col_gap) / 2
    right_x = inner_x + col_w + col_gap

    def draw_kv(x: float, y: float, label: str, value: str) -> None:
        pdf.setFillColor(MUTED)
        pdf.setFont("Helvetica-Bold", 7.5)
        pdf.drawString(x, y, label.upper())
        pdf.setFillColor(PLUM)
        pdf.setFont("Helvetica-Bold", 10.5)
        pdf.drawString(x, y - 5.2 * mm, _fit_text(pdf, value, col_w, "Helvetica-Bold", 10.5))

    draw_kv(inner_x, cursor_y, "Journey Date", snapshot.travel_date)
    draw_kv(right_x, cursor_y, "Seat Numbers", ", ".join(snapshot.seat_numbers))
    cursor_y -= 16 * mm

    if snapshot.departure_time or snapshot.arrival_time:
        if snapshot.departure_time:
            draw_kv(inner_x, cursor_y, "Departure Time", snapshot.departure_time)
        if snapshot.arrival_time:
            draw_kv(right_x, cursor_y, "Arrival Time", snapshot.arrival_time)
        cursor_y -= 16 * mm

    draw_kv(inner_x, cursor_y, "Boarding Point", snapshot.boarding_point)
    draw_kv(right_x, cursor_y, "Dropping Point", snapshot.dropping_point)
    cursor_y -= 16 * mm

    if snapshot.total_fare_inr is not None:
        fare_box_h = 14 * mm
        fare_box_y = cursor_y - fare_box_h + 4 * mm
        pdf.setFillColor(IVORY)
        pdf.setStrokeColor(BORDER)
        pdf.roundRect(inner_x, fare_box_y, inner_w, fare_box_h, 2.5 * mm, fill=1, stroke=1)
        pdf.setFillColor(MUTED)
        pdf.setFont("Helvetica-Bold", 9)
        pdf.drawString(inner_x + 5 * mm, fare_box_y + 5.2 * mm, "TOTAL FARE")
        pdf.setFillColor(PLUM)
        pdf.setFont("Helvetica-Bold", 13)
        pdf.drawRightString(
            inner_x + inner_w - 5 * mm,
            fare_box_y + 4.8 * mm,
            _format_inr(snapshot.total_fare_inr),
        )
        cursor_y = fare_box_y - 10 * mm

    # Passenger details table
    pdf.setFillColor(ROSEWOOD)
    pdf.setFont("Helvetica-Bold", 8.5)
    pdf.drawString(inner_x, cursor_y, "PASSENGER DETAILS")
    cursor_y -= 5 * mm

    # Header bar
    tbl_h = 8 * mm
    pdf.setFillColor(PLUM)
    pdf.rect(inner_x, cursor_y - tbl_h + 2 * mm, inner_w, tbl_h, fill=1, stroke=0)
    pdf.setFillColor(IVORY)
    pdf.setFont("Helvetica-Bold", 8)
    pdf.drawString(inner_x + 4 * mm, cursor_y - 3.2 * mm, "PASSENGER NAME")
    pdf.drawString(inner_x + 76 * mm, cursor_y - 3.2 * mm, "AGE / GENDER")
    pdf.drawString(inner_x + 114 * mm, cursor_y - 3.2 * mm, "PHONE")
    pdf.drawRightString(inner_x + inner_w - 4 * mm, cursor_y - 3.2 * mm, "SEAT")
    cursor_y -= tbl_h + 1 * mm

    for index, passenger in enumerate(snapshot.passengers):
        row_h = 10 * mm
        row_bottom = cursor_y - row_h + 2 * mm
        if row_bottom < body_y + 20 * mm:
            break
        if index % 2 == 1:
            pdf.setFillColor(colors.HexColor("#FBF4EE"))
            pdf.rect(inner_x, row_bottom, inner_w, row_h, fill=1, stroke=0)
        pdf.setStrokeColor(BORDER)
        pdf.setLineWidth(0.5)
        pdf.line(inner_x, row_bottom, inner_x + inner_w, row_bottom)

        meta_parts = []
        if passenger.age is not None:
            meta_parts.append(str(passenger.age))
        if passenger.gender:
            meta_parts.append(passenger.gender)
        meta_text = " / ".join(meta_parts) if meta_parts else "-"
        phone_text = passenger.phone or "-"

        pdf.setFillColor(PLUM)
        pdf.setFont("Helvetica-Bold", 9.5)
        pdf.drawString(
            inner_x + 4 * mm,
            row_bottom + 3.5 * mm,
            _fit_text(pdf, passenger.name, 68 * mm, "Helvetica-Bold", 9.5),
        )
        pdf.setFillColor(MUTED)
        pdf.setFont("Helvetica", 9)
        pdf.drawString(
            inner_x + 76 * mm,
            row_bottom + 3.5 * mm,
            _fit_text(pdf, meta_text, 35 * mm, "Helvetica", 9),
        )
        pdf.drawString(
            inner_x + 114 * mm,
            row_bottom + 3.5 * mm,
            _fit_text(pdf, phone_text, 30 * mm, "Helvetica", 9),
        )
        pdf.setFillColor(PLUM)
        pdf.setFont("Helvetica-Bold", 9.5)
        pdf.drawRightString(
            inner_x + inner_w - 4 * mm,
            row_bottom + 3.5 * mm,
            passenger.seat_number,
        )
        cursor_y -= row_h

    # Note inside bottom of card
    note_y = body_y + 13 * mm
    pdf.setFillColor(MUTED)
    _draw_wrapped_lines(
        pdf,
        "Please carry this e-ticket (digital or printed) along with a valid photo ID "
        "and keep your PNR handy for boarding or managing your reservation.",
        inner_x,
        note_y,
        inner_w,
        "Helvetica",
        8.5,
        4.2 * mm,
        max_lines=2,
    )

    # Bottom plum footer strip
    footer_h = 12 * mm
    footer_y = body_y - footer_h
    pdf.setFillColor(PLUM)
    pdf.roundRect(margin, footer_y, card_w, footer_h + 2 * mm, 4 * mm, fill=1, stroke=0)
    pdf.rect(margin, footer_y + footer_h - 2 * mm, card_w, 4 * mm, fill=1, stroke=0)
    pdf.setFillColor(CHAMPAGNE)
    pdf.setFont("Helvetica-Bold", 8.5)
    pdf.drawCentredString(
        width / 2,
        footer_y + 4.3 * mm,
        "AUVORA  ·  Your journey, your way.",
    )

    pdf.showPage()
    pdf.save()
    return buffer.getvalue()
