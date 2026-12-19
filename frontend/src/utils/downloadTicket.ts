import type { BookingSummary } from '../types/api';

export async function downloadTicket(summary: BookingSummary) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF();
  const { booking, trip, route, boardingStop, dropStop } = summary;
  const plum = '#321329', rose = '#a83250', cream = '#fff5eb';
  const text = (value: string, x: number, y: number, size = 11) => {
    pdf.setFontSize(size);
    pdf.text(value, x, y);
  };
  pdf.setFillColor(plum);
  pdf.rect(0, 0, 210, 32, 'F');
  try {
    const mark = new Image();
    mark.src = '/images/auvora-mark.svg';
    await mark.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 100; canvas.height = 74;
    canvas.getContext('2d')?.drawImage(mark, 0, 0, 100, 74);
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 16, 7, 19, 14);
  } catch { /* The wordmark remains available if the image cannot load. */ }
  pdf.setTextColor(cream);
  pdf.setFont('helvetica', 'bold');
  text('AUVORA', 40, 16, 21);
  text('BUS E-TICKET', 40, 24, 9);
  pdf.setTextColor(rose);
  text('BOOKING REFERENCE', 16, 45, 9);
  text(booking.pnr, 16, 55, 19);
  pdf.setTextColor(plum);
  text(`Status: ${booking.status}`, 16, 64);
  pdf.setFillColor(cream);
  pdf.roundedRect(16, 71, 178, 20, 3, 3, 'F');
  const routeLabel = `${route?.origin ?? 'Origin'}  >  ${route?.destination ?? 'Destination'}`;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  text(routeLabel, 21, 83, Math.min(15, 15 * 166 / Math.max(166, pdf.getTextWidth(routeLabel))));
  let y = 103;
  const row = (label: string, value: string) => {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    const lines: string[] = pdf.splitTextToSize(value, 124);
    const height = Math.max(9, lines.length * 5 + 3);
    if (y + height > 280) { pdf.addPage(); y = 20; }
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(rose);
    text(label.toUpperCase(), 16, y, 9);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    pdf.setTextColor(plum);
    pdf.text(lines, 66, y);
    y += height;
    pdf.setDrawColor('#e6cfc4');
    pdf.line(16, y - 3, 194, y - 3);
  };
  const time = (value?: string | null) => value ? value.replace('T', ' ').slice(0, 16) : 'Not provided';
  row('Travel date', trip?.travel_date ?? 'Not provided');
  row('Departure', time(trip?.departure_at));
  row('Arrival', time(trip?.arrival_at));
  row('Bus service', [trip?.operator_name, trip?.bus_name, trip?.bus_type].filter(Boolean).join(' / ') || 'Not provided');
  if (trip?.demo_label) row('Inventory', trip.demo_label);
  row('Boarding', boardingStop?.name ?? 'Not provided');
  row('Dropping', dropStop?.name ?? 'Not provided');
  for (const passenger of booking.passengers?.length ? booking.passengers : [{ name: booking.passenger_name, age: null, gender: null, seat_number: booking.seat_numbers[0] }]) {
    if (y > 260) { pdf.addPage(); y = 20; }
    row('Passenger', [passenger.name, passenger.seat_number ? `Seat ${passenger.seat_number}` : '', passenger.age ? `${passenger.age} years` : '', passenger.gender].filter(Boolean).join(' / '));
  }
  if (y > 260) { pdf.addPage(); y = 20; }
  row('Seats', booking.seat_numbers.join(', '));
  if (trip?.fare_inr != null) {
    row('Fare breakdown', `${booking.seat_numbers.length} seat(s) at INR ${trip.fare_inr.toLocaleString('en-IN')} each`);
  }
  row('Total fare', booking.total_fare_inr == null ? 'Not provided' : `INR ${booking.total_fare_inr.toLocaleString('en-IN')}`);
  if (y > 230) { pdf.addPage(); y = 20; }
  row('Travel notes', 'Carry your ticket and arrive at the boarding point before departure.');
  row('Cancellation', 'Review the cancellation options in My Bookings.');
  pdf.save(`AUVORA_Ticket_${booking.pnr}.pdf`);
}
