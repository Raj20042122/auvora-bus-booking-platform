import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeftRight, ArrowRight, CalendarDays, MapPin, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { tripsApi } from '../../services/trips';
import type { CityDto, RouteDto } from '../../types/api';
import { localDate } from '../../utils/dates';
import { Button } from '../common/Button';
import { CitySelect } from './CitySelect';
import { DatePicker } from './DatePicker';

const schema = z.object({ origin: z.string().min(1, 'Choose a departure city.'), destination: z.string().min(1, 'Choose a destination.'), travelDate: z.string().min(1, 'Choose your travel date.') }).refine((value) => value.origin !== value.destination, { path: ['destination'], message: 'Choose two different cities.' });
type Fields = z.infer<typeof schema>;
type Props = { routes: RouteDto[]; initialRouteId?: number; initialOrigin?: string; initialDestination?: string; initialDate?: string; compact?: boolean; disabled?: boolean; onSearch: (values: { routeId?: number; origin: string; destination: string; travelDate: string }) => void };

export function TripSearchForm({ routes, initialRouteId, initialOrigin, initialDestination, initialDate, compact = false, disabled = false, onSearch }: Props) {
  const [cities, setCities] = useState<CityDto[]>([]);
  const [cityError, setCityError] = useState('');
  const initialRoute = routes.find((route) => route.id === initialRouteId);
  const initialFrom = initialRoute?.origin ?? initialOrigin ?? '';
  const initialTo = initialRoute?.destination ?? initialDestination ?? '';
  const { control, handleSubmit, formState: { errors }, reset, setValue, watch } = useForm<Fields>({ resolver: zodResolver(schema), defaultValues: { origin: initialFrom, destination: initialTo, travelDate: initialDate || localDate() } });
  const origin = watch('origin');
  const destination = watch('destination');

  useEffect(() => {
    let active = true;
    tripsApi.cities().then((data) => { if (active) setCities(data); })
      .catch(() => { if (active) setCityError('City list could not be loaded. Please retry shortly.'); });
    return () => { active = false; };
  }, []);
  useEffect(() => { reset({ origin: initialFrom, destination: initialTo, travelDate: initialDate || localDate() }); }, [initialFrom, initialTo, initialDate, reset]);

  const submit = handleSubmit((values) => {
    const route = routes.find((item) => item.origin.toLowerCase() === values.origin.toLowerCase() && item.destination.toLowerCase() === values.destination.toLowerCase());
    onSearch({ ...(route ? { routeId: route.id } : {}), origin: values.origin, destination: values.destination, travelDate: values.travelDate });
  });
  return <form className={`grid gap-4 ${compact ? 'md:grid-cols-[1fr_auto_1fr_1fr_auto]' : 'md:grid-cols-[1fr_auto_1fr_1fr_auto]'}`} onSubmit={submit}>
    <div><label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-slate-500" htmlFor="search-origin"><MapPin size={14} className="text-blue" /> From</label><Controller name="origin" control={control} render={({ field }) => <CitySelect id="search-origin" kind="departure" cities={cities} value={field.value} disabled={disabled || !cities.length} error={Boolean(errors.origin)} onChange={field.onChange} onBlur={field.onBlur} />} />{errors.origin && <p className="field-error">{errors.origin.message}</p>}</div>
    <button type="button" title="Swap origin and destination" aria-label="Swap origin and destination" className="my-0 grid size-11 place-items-center justify-self-center rotate-90 rounded-xl border border-line bg-white text-blue transition hover:bg-sky disabled:opacity-50 md:mt-6 md:self-end md:justify-self-auto md:rotate-0" disabled={disabled || !origin || !destination} onClick={() => { setValue('origin', destination, { shouldValidate: true }); setValue('destination', origin, { shouldValidate: true }); }}><ArrowLeftRight size={18} /></button>
    <div><label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-slate-500" htmlFor="search-destination"><MapPin size={14} className="text-blue" /> To</label><Controller name="destination" control={control} render={({ field }) => <CitySelect id="search-destination" kind="destination" cities={cities} value={field.value} disabled={disabled || !cities.length} error={Boolean(errors.destination)} onChange={field.onChange} onBlur={field.onBlur} />} />{errors.destination && <p className="field-error">{errors.destination.message}</p>}</div>
    <div><label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-slate-500" htmlFor="travel-date"><CalendarDays size={14} className="text-blue" /> Travel date</label><Controller name="travelDate" control={control} render={({ field }) => <DatePicker id="travel-date" value={field.value} minDate={localDate()} disabled={disabled} error={Boolean(errors.travelDate)} onChange={field.onChange} onBlur={field.onBlur} />} />{errors.travelDate && <p className="field-error">{errors.travelDate.message}</p>}</div>
    <div className="flex items-end"><Button type="submit" disabled={disabled || !routes.length || !cities.length} className="w-full md:w-auto"><Search size={17} /> Find buses <ArrowRight size={16} /></Button></div>
    {cityError && <p role="alert" className="field-error md:col-span-full">{cityError}</p>}
  </form>;
}
