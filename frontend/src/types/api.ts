export interface CityDto { id: number; name: string; state: string; active: boolean }
export interface RouteDto { id: number; name: string; origin: string; destination: string; distance_km?: number; duration_minutes?: number; status?: string }
export interface StopDto { id: number; route_id: number; name: string; sequence: number }
export interface TripDto {
  id: number; route_id: number; bus_name: string; travel_date: string;
  departure_at?: string | null; arrival_at?: string | null; fare_inr?: number; bus_type?: string;
  operator_name?: string; demo_label?: string; registration?: string | null; total_seats?: number;
  available_seats?: number; distance_km?: number; duration_minutes?: number; amenities?: string[]; active?: boolean;
}
export interface SeatDto { id: number; seat_number: string; available: boolean; row_number?: number; column_number?: number; seat_type?: string; deck?: string }
export interface BookingCreateDto {
  trip_id: number; seat_ids: number[]; passenger_name: string; passenger_email: string;
  passenger_phone: string; passengers?: PassengerDto[]; boarding_stop_id: number; drop_stop_id: number;
}
export interface PassengerDto { name: string; age?: number | null; gender?: string | null; email: string; phone: string; seat_id?: number; seat_number?: string }
export interface BookingDto {
  id: number; pnr: string; trip_id: number; seat_id: number; seat_ids: number[]; seat_numbers: string[];
  passenger_name: string; passenger_email: string; passenger_phone: string; boarding_stop_id: number;
  drop_stop_id: number; status: 'CONFIRMED' | 'CANCELLED' | string; total_fare_inr?: number | null;
  passengers?: PassengerDto[];
}
export interface TripAvailability { trip: TripDto; availableSeats: number; totalSeats: number }
export interface BookingSummary {
  booking: BookingDto; trip?: TripDto; route?: RouteDto; seat?: SeatDto; seats?: SeatDto[];
  boardingStop?: StopDto; dropStop?: StopDto;
}
export interface PassengerAccountDto { id: number; full_name: string; email: string; phone: string | null; created_at: string }
export interface SavedPassengerDto { id: number; name: string; age: number; gender: string; label: 'Self' | 'Family' | 'Other' }
export interface AccountBookingDto extends BookingDto {
  bus_name: string; operator_name?: string | null; demo_label?: string; bus_type: string; origin: string; destination: string; travel_date: string;
  departure_at: string | null; arrival_at: string | null;
}
