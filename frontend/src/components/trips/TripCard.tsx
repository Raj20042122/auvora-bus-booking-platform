import { ArrowRight, Armchair, BusFront, CalendarDays, MapPin } from 'lucide-react';
import { formatDate } from '../../utils/dates';
import type { RouteDto, TripAvailability } from '../../types/api';
import { Button } from '../common/Button';

type TripCardProps = {
  item: TripAvailability;
  route?: RouteDto;
  onChoose: () => void;
};

export function TripCard({ item, route, onChoose }: TripCardProps) {
  const soldOut = item.availableSeats === 0;
  const formatTime = (value?: string | null) => value ? new Date(value).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }) : 'Time unavailable';
  const duration = item.trip.duration_minutes ?? route?.duration_minutes ?? 0;
  const durationLabel = duration ? `${Math.floor(duration / 60)}h${duration % 60 ? ` ${duration % 60}m` : ''}` : 'Duration unavailable';
  const fare = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(item.trip.fare_inr ?? 0);
  return <article className="trip-card">
    <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[1.1fr_1.5fr_1fr_auto] lg:items-center">
      <div className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#F6E9DC] text-terracotta"><BusFront size={22} strokeWidth={1.75} /></span>
        <div className="min-w-0"><h3 className="truncate font-display text-base font-bold text-ink">{item.trip.operator_name || item.trip.bus_name}</h3><p className="mt-1 truncate text-xs text-muted">{item.trip.bus_name} · {item.trip.bus_type}</p><p className="mt-1 text-[10px] text-muted">Service {item.trip.registration || `RV-${String(item.trip.id).padStart(5, '0')}`}</p>{item.trip.demo_label && <p className="mt-1 text-[11px] font-semibold text-muted">{item.trip.demo_label}</p>}</div>
      </div>
      <div className="flex min-w-0 items-center gap-3 rounded-xl bg-canvas px-4 py-3">
        <div className="min-w-0"><p className="truncate font-semibold text-navy">{formatTime(item.trip.departure_at)}</p><p className="mt-1 text-[11px] text-muted">{route?.origin || 'Origin unavailable'}</p></div>
        <ArrowRight size={17} className="shrink-0 text-blue" aria-hidden="true" />
        <div className="min-w-0"><p className="truncate font-semibold text-navy">{formatTime(item.trip.arrival_at)}</p><p className="mt-1 text-[11px] text-muted">{route?.destination || 'Destination unavailable'}</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5"><CalendarDays size={15} className="text-blue" />{formatDate(item.trip.travel_date)}</span>
        <span className={`inline-flex items-center gap-1.5 font-semibold ${soldOut ? 'text-danger' : 'text-success'}`}><Armchair size={15} />{soldOut ? 'Sold out' : `${item.availableSeats} seats available`}</span>
        <span className="font-semibold text-navy">{fare} <span className="font-normal text-muted">per seat</span></span>
      </div>
      <Button onClick={onChoose} disabled={soldOut} className="w-full lg:w-auto">{soldOut ? 'Unavailable' : 'View seats'} <ArrowRight size={16} /></Button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3 text-[11px] text-muted sm:px-6"><span className="inline-flex items-center gap-2"><MapPin size={13} className="text-blue" />Board {route?.origin || 'Origin'} · Drop {route?.destination || 'Destination'} · Approx. {item.trip.distance_km ?? route?.distance_km ?? '—'} km · {durationLabel}</span><span>{item.trip.amenities?.join(' · ') || item.trip.demo_label || 'Simulated demonstration inventory'}</span></div>
  </article>;
}
