import type { ReactNode } from 'react';
import { Armchair, BusFront, CalendarDays, CheckCircle2, Mail, MapPin, Phone, ShieldCheck, TicketCheck, UserRound, Wallet } from 'lucide-react';
import type { BookingSummary, PassengerDto } from '../../types/api';
import { formatDate } from '../../utils/dates';

function timeLabel(value?: string | null) {
  if (!value) return 'Time unavailable';
  const parsed = new Date(value.replace(' ', 'T'));
  return Number.isNaN(parsed.getTime()) ? 'Time unavailable' : parsed.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

function durationLabel(minutes?: number) {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h${mins ? ` ${mins}m` : ''}`;
}

export function BookingSummaryCard({ summary, greeting, footer }: { summary: BookingSummary; greeting?: string; footer?: ReactNode }) {
  const { booking, trip, route } = summary;
  const status = booking.status.toUpperCase();
  const confirmed = status === 'CONFIRMED';
  const passengers: PassengerDto[] = booking.passengers?.length ? booking.passengers : [{ name: booking.passenger_name, email: booking.passenger_email, phone: booking.passenger_phone }];
  const operatorName = trip?.operator_name || trip?.bus_name || '';
  const seatCount = summary.seats?.length || passengers.length || 1;
  const seatLabel = (summary.seats?.length ? summary.seats.map((seat) => seat.seat_number).join(', ') : summary.seat?.seat_number) || 'Details unavailable';
  const fareFormatted = booking.total_fare_inr != null ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(booking.total_fare_inr) : null;
  const journeyDuration = durationLabel(trip?.duration_minutes ?? route?.duration_minutes);
  const boardingName = summary.boardingStop?.name || 'Boarding stop unavailable';
  const droppingName = summary.dropStop?.name || 'Drop-off stop unavailable';

  return <article className="boarding-pass">
    <div className="boarding-pass-head">
      <div className="boarding-pass-brand">
        <img src="/images/auvora-mark.svg" alt="" aria-hidden="true" />
        <div className="boarding-pass-brand-copy">
          {greeting ? (
            <>
              <p className="boarding-pass-kicker"><CheckCircle2 size={13} aria-hidden="true" /> Booking {status.toLowerCase()}</p>
              <h1 className="boarding-pass-greeting">{greeting}</h1>
            </>
          ) : (
            <>
              <p className="boarding-pass-pnr-label">Booking reference (PNR)</p>
              <p className="boarding-pass-pnr">{booking.pnr}</p>
            </>
          )}
        </div>
      </div>

      <div className="boarding-pass-head-right">
        {greeting && (
          <div className="boarding-pass-pnr-box">
            <span>PNR Reference</span>
            <strong>{booking.pnr}</strong>
          </div>
        )}
        <span className={`boarding-pass-status ${confirmed ? 'is-confirmed' : status === 'CANCELLED' ? 'is-cancelled' : 'is-neutral'}`}>
          <TicketCheck size={14} />{status}
        </span>
      </div>
    </div>
    <div className="boarding-pass-trim" aria-hidden="true" />

    <div className="boarding-pass-body">
      {route && (
        <div className="boarding-pass-route">
          <div className="boarding-pass-stop">
            <span className="boarding-pass-icon"><MapPin size={19} /></span>
            <div className="min-w-0">
              <p className="boarding-pass-stop-tag">Departure</p>
              <p className="boarding-pass-city">{route.origin}</p>
              <p className="boarding-pass-time">{timeLabel(trip?.departure_at)}</p>
              <p className="boarding-pass-stand">{boardingName}</p>
            </div>
          </div>
          <div className="boarding-pass-track" aria-hidden="true">
            <div className="boarding-pass-track-line">
              <i className="bp-dot" />
              <span className="boarding-pass-bus"><BusFront size={17} /></span>
              <i className="bp-dot" />
            </div>
            {journeyDuration && <span className="boarding-pass-duration">{journeyDuration}</span>}
          </div>
          <div className="boarding-pass-stop is-end">
            <div className="min-w-0">
              <p className="boarding-pass-stop-tag">Arrival</p>
              <p className="boarding-pass-city">{route.destination}</p>
              <p className="boarding-pass-time">{timeLabel(trip?.arrival_at)}</p>
              <p className="boarding-pass-stand">{droppingName}</p>
            </div>
            <span className="boarding-pass-icon"><MapPin size={19} /></span>
          </div>
        </div>
      )}

      <div className="boarding-pass-grid">
        <div className="boarding-pass-section">
          <h3>Journey details</h3>
          <div className="boarding-pass-details">
            {trip && (
              <div className="boarding-pass-kv">
                <CalendarDays size={16} />
                <div>
                  <span>Travel date</span>
                  <strong>{formatDate(trip.travel_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</strong>
                </div>
              </div>
            )}
            {operatorName && (
              <div className="boarding-pass-kv">
                <BusFront size={16} />
                <div>
                  <span>Operator</span>
                  <strong>{operatorName}</strong>
                </div>
              </div>
            )}
            {trip?.bus_type && (
              <div className="boarding-pass-kv">
                <ShieldCheck size={16} />
                <div>
                  <span>Coach type</span>
                  <strong>{trip.bus_type}</strong>
                </div>
              </div>
            )}
            <div className="boarding-pass-kv">
              <Armchair size={16} />
              <div>
                <span>Seat{seatCount === 1 ? '' : 's'} ({seatCount})</span>
                <strong>{seatLabel}</strong>
              </div>
            </div>
          </div>

          <div className="boarding-pass-fare">
            <div>
              <span className="boarding-pass-fare-label"><Wallet size={16} /> Total fare</span>
              <span className="boarding-pass-fare-sub">{seatCount} seat{seatCount === 1 ? '' : 's'} included</span>
            </div>
            <strong>{fareFormatted ?? 'Not recorded'}</strong>
          </div>
        </div>

        <div className="boarding-pass-section boarding-pass-passengers">
          <h3>Passenger{passengers.length === 1 ? '' : 's'} <span>{passengers.length}</span></h3>
          <div className="boarding-pass-pax-list">
            {passengers.map((passenger, index) => (
              <div key={`${passenger.seat_id ?? index}`} className="boarding-pass-pax">
                <div className="boarding-pass-pax-top">
                  <span className="boarding-pass-avatar" aria-hidden="true"><UserRound size={17} /></span>
                  <div className="min-w-0 flex-1">
                    <strong className="capitalize">{passenger.name}</strong>
                    {passenger.age != null && <p>Age {passenger.age}{passenger.gender ? ` · ${passenger.gender}` : ''}</p>}
                  </div>
                  {passenger.seat_number && <span className="boarding-pass-seat-pill">Seat {passenger.seat_number}</span>}
                </div>
                <div className="boarding-pass-pax-contact">
                  <span><Mail size={14} /><em className="break-all not-italic">{passenger.email}</em></span>
                  <span><Phone size={14} />{passenger.phone}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>

    {footer && (
      <div className="boarding-pass-perforation" aria-hidden="true">
        <span className="bp-notch bp-notch-left" />
        <span className="bp-dash" />
        <span className="bp-notch bp-notch-right" />
      </div>
    )}
    {footer}
  </article>;
}
