import { apiClient } from './apiClient';
import type { AccountBookingDto, PassengerAccountDto, SavedPassengerDto } from '../types/api';

export const accountsApi = {
  async me() { return (await apiClient.get<PassengerAccountDto>('/auth/me')).data; },
  async register(data: { full_name: string; email: string; phone: string; password: string }) {
    return (await apiClient.post<PassengerAccountDto>('/auth/register', data)).data;
  },
  async login(data: { email: string; password: string }) {
    return (await apiClient.post<PassengerAccountDto>('/auth/login', data)).data;
  },
  async logout() { await apiClient.post('/auth/logout'); },
  async updateProfile(data: { full_name: string; phone: string }) {
    return (await apiClient.patch<PassengerAccountDto>('/account/profile', data)).data;
  },
  async passengers() { return (await apiClient.get<SavedPassengerDto[]>('/account/passengers')).data; },
  async addPassenger(data: Omit<SavedPassengerDto, 'id'>) {
    return (await apiClient.post<SavedPassengerDto>('/account/passengers', data)).data;
  },
  async updatePassenger(id: number, data: Omit<SavedPassengerDto, 'id'>) {
    return (await apiClient.patch<SavedPassengerDto>(`/account/passengers/${id}`, data)).data;
  },
  async deletePassenger(id: number) { await apiClient.delete(`/account/passengers/${id}`); },
  async bookings(status: 'all' | 'upcoming' | 'completed' | 'cancelled') {
    return (await apiClient.get<AccountBookingDto[]>('/account/bookings', { params: { status } })).data;
  },
  async booking(pnr: string) { return (await apiClient.get<AccountBookingDto>(`/account/bookings/${encodeURIComponent(pnr)}`)).data; },
  async claimBooking(pnr: string, contact: string) { return (await apiClient.post<AccountBookingDto>('/account/bookings/claim', { pnr, contact })).data; },
  async cancelBooking(pnr: string) { return (await apiClient.patch<AccountBookingDto>(`/account/bookings/${encodeURIComponent(pnr)}/cancel`)).data; },
  googleSignIn() {
    window.location.assign(`${apiClient.defaults.baseURL || ''}/auth/google/start`);
  },
};
