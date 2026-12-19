import { apiClient } from './apiClient';
import type { BookingCreateDto, BookingDto, BookingSummary } from '../types/api';
import { tripsApi } from './trips';

export const bookingsApi = {
  async create(payload: BookingCreateDto) {
    const { data } = await apiClient.post<BookingDto>('/bookings', payload);
    return data;
  },
  async get(pnr: string, contact?: string) {
    const { data } = await apiClient.get<BookingDto>(`/bookings/${encodeURIComponent(pnr)}`, { params: contact ? { contact } : undefined });
    return data;
  },
  async cancel(pnr: string, contact?: string) {
    const { data } = await apiClient.patch<BookingDto>(`/bookings/${encodeURIComponent(pnr)}/cancel`, undefined, { params: contact ? { contact } : undefined });
    return data;
  },
  async summary(pnr: string, contact?: string): Promise<BookingSummary> {
    const booking = await this.get(pnr, contact);
    const trip = await tripsApi.trip(booking.trip_id);
    const route = await tripsApi.route(trip.route_id);
    if (!trip || !route) return { booking, trip, route };
    const [stops, seats] = await Promise.all([tripsApi.stops(route.id), tripsApi.seats(trip.id)]);
    const seatIds = booking.seat_ids?.length ? booking.seat_ids : [booking.seat_id];
    return {
      booking,
      trip,
      route,
      seat: seats.find((item) => item.id === booking.seat_id),
      seats: seats.filter((item) => seatIds.includes(item.id)),
      boardingStop: stops.find((item) => item.id === booking.boarding_stop_id),
      dropStop: stops.find((item) => item.id === booking.drop_stop_id),
    };
  },
};
