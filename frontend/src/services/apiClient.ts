import axios from 'axios';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 45_000,
  withCredentials: true,
  headers: { Accept: 'application/json' },
});

export function apiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.') {
  if (!axios.isAxiosError(error)) return error instanceof Error ? error.message : fallback;
  if (!error.response) return 'Unable to reach the booking service. Check your connection and try again.';

  const status = error.response.status;
  const detail = error.response.data?.detail;
  if (status === 409) return 'That seat was just booked by another passenger. Refresh availability and choose another seat.';
  if (status === 404) return typeof detail === 'string' ? detail : 'We couldn’t find that trip or booking.';
  if (status === 400) return typeof detail === 'string' ? detail : 'Please review the trip details and try again.';
  if (status === 422 && Array.isArray(detail)) {
    return detail.map((item: { loc?: (string | number)[]; msg?: string }) => {
      const field = item.loc?.at(-1);
      return `${field ? `${String(field).replaceAll('_', ' ')}: ` : ''}${item.msg || 'Invalid value'}`;
    }).join(' ');
  }
  if (typeof detail === 'string') return detail;
  return status >= 500 ? 'The booking service had a problem. Please try again in a moment.' : fallback;
}
