import { apiClient } from './apiClient';
import type { CityDto, RouteDto, SeatDto, StopDto, TripDto, TripAvailability } from '../types/api';

export const tripsApi = {
  async cities() {
    const { data } = await apiClient.get<CityDto[]>('/cities');
    return data;
  },
  async routes() {
    const { data } = await apiClient.get<RouteDto[]>('/routes');
    return data;
  },
  async route(routeId: number) {
    const { data } = await apiClient.get<RouteDto>(`/routes/${routeId}`);
    return data;
  },
  async stops(routeId: number) {
    const { data } = await apiClient.get<StopDto[]>(`/routes/${routeId}/stops`);
    return data;
  },
  async search(params: { route_id?: number; travel_date?: string; origin?: string; destination?: string; bus_type?: string } = {}) {
    const { data } = await apiClient.get<TripDto[]>('/trips', { params });
    return data;
  },
  async trip(tripId: number) {
    const { data } = await apiClient.get<TripDto>(`/trips/${tripId}`);
    return data;
  },
  async seats(tripId: number) {
    const { data } = await apiClient.get<SeatDto[]>(`/trips/${tripId}/seats`);
    return data;
  },
  async searchWithAvailability(params: { route_id?: number; origin?: string; destination?: string; travel_date: string; bus_type?: string }) {
    const trips = await this.search(params);
    return trips.map((trip): TripAvailability => ({ trip, availableSeats: trip.available_seats ?? 0, totalSeats: trip.total_seats ?? 0 }));
  },
};
