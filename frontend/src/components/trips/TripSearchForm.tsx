import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeftRight, ArrowRight, CalendarDays, MapPin, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { tripsApi } from '../../services/trips';
import type { CityDto, RouteDto } from '../../types/api';
import { localDate } from '../../utils/dates';
import { Button } from '../common/Button';

const schema = z.object({ origin: z.string().min(1, 'Choose a departure city.'), destination: z.string().min(1, 'Choose a destination.'), travelDate: z.string().min(1, 'Choose your travel date.') }).refine((value) => value.origin !== value.destination, { path: ['destination'], message: 'Choose two different cities.' });
type Fields = z.infer<typeof schema>;
type Props = { routes: RouteDto[]; initialRouteId?: number; initialOrigin?: string; initialDestination?: string; initialDate?: string; compact?: boolean; disabled?: boolean; onSearch: (values: { routeId?: number; origin: string; destination: string; travelDate: string }) => void };

export function TripSearchForm({ routes, initialRouteId, initialOrigin, initialDestination, initialDate, compact = false, disabled = false, onSearch }: Props) {
  const [cities, setCities] = useState<CityDto[]>([]);
  const [cityError, setCityError] = useState('');
  const initialRoute = routes.find((route) => route.id === initialRouteId);
  const initialFrom = initialRoute?.origin ?? initialOrigin ?? '';
  const initialTo = initialRoute?.destination ?? initialDestination ?? '';
  const { register, handleSubmit, formState: { errors }, reset, setValue, watch } = useForm<Fields>({ resolver: zodResolver(schema), defaultValues: { origin: initialFrom, destination: initialTo, travelDate: initialDate || localDate(1) } });
  const origin = watch('origin');
  const destination = watch('destination');
  const sortedCities = useMemo(() => [...cities].sort((a, b) => a.name.localeCompare(b.name)), [cities]);

  useEffect(() => {
    let active = true;
    tripsApi.cities().then((data) => { if (active) setCities(data); })
      .catch(() => { if (active) setCityError('City list could not be loaded. Please retry shortly.'); });
    return () => { active = false; };
  }, []);
  useEffect(() => { reset({ origin: initialFrom, destination: initialTo, travelDate: initialDate || localDate(1) }); }, [initialFrom, initialTo, initialDate, reset]);

  const submit = handleSubmit((values) => {
    const route = routes.find((item) => item.origin.toLowerCase() === values.origin.toLowerCase() && item.destination.toLowerCase() === values.destination.toLowerCase());
    onSearch({ ...(route ? { routeId: route.id } : {}), origin: values.origin, destination: values.destination, travelDate: values.travelDate });
  });
  return <form className={`grid gap-4 ${compact ? 'md:grid-cols-[1fr_auto_1fr_1fr_auto]' : 'md:grid-cols-[1fr_auto_1fr_1fr_auto]'}`} onSubmit={submit}>
    <div><label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-slate-500" htmlFor="search-origin"><MapPin size={14} className="text-blue" /> From</label><select id="search-origin" className="field-control" disabled={disabled || !cities.length} {...register('origin')}><option value="">Choose departure</option>{sortedCities.map((city) => <option key={city.id} value={city.name}>{city.name}, {city.state}</option>)}</select>{errors.origin && <p className="field-error">{errors.origin.message}</p>}</div>
    <button type="button" title="Swap origin and destination" aria-label="Swap origin and destination" className="mt-6 grid size-11 place-items-center self-end rounded-xl border border-line bg-white text-blue transition hover:bg-sky disabled:opacity-50" disabled={disabled || !origin || !destination} onClick={() => { setValue('origin', destination, { shouldValidate: true }); setValue('destination', origin, { shouldValidate: true }); }}><ArrowLeftRight size={18} /></button>
    <div><label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-slate-500" htmlFor="search-destination"><MapPin size={14} className="text-blue" /> To</label><select id="search-destination" className="field-control" disabled={disabled || !cities.length} {...register('destination')}><option value="">Choose destination</option>{sortedCities.map((city) => <option key={city.id} value={city.name}>{city.name}, {city.state}</option>)}</select>{errors.destination && <p className="field-error">{errors.destination.message}</p>}</div>
    <div><label className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-slate-500" htmlFor="travel-date"><CalendarDays size={14} className="text-blue" /> Travel date</label><input id="travel-date" type="date" min={localDate()} className="field-control" disabled={disabled} {...register('travelDate')} />{errors.travelDate && <p className="field-error">{errors.travelDate.message}</p>}</div>
    <div className="flex items-end"><Button type="submit" disabled={disabled || !routes.length || !cities.length} className="w-full md:w-auto"><Search size={17} /> Find buses <ArrowRight size={16} /></Button></div>
    {cityError && <p role="alert" className="field-error md:col-span-full">{cityError}</p>}
  </form>;
}
