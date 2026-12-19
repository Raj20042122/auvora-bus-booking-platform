import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BusFront, Check, ChevronDown, Search, Star } from 'lucide-react';
import type { CityDto } from '../../types/api';

const popular = ['Amritsar', 'Chandigarh', 'Delhi', 'Jaipur', 'Jalandhar', 'Ludhiana', 'Manali', 'Noida'];

type Props = {
  id: string; kind: 'departure' | 'destination'; cities: CityDto[]; value: string;
  disabled?: boolean; error?: boolean; onChange: (value: string) => void; onBlur: () => void;
};

export function CitySelect({ id, kind, cities, value, disabled, error, onChange, onBlur }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [placement, setPlacement] = useState({ above: false, maxHeight: 440 });
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = cities.find((city) => city.name === value);
  const groups = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matches = cities.filter((city) => `${city.name} ${city.state}`.toLowerCase().includes(term)).sort((a, b) => a.name.localeCompare(b.name));
    if (term) return [{ label: 'Search results', cities: matches }];
    return [
      { label: 'Popular cities', cities: popular.flatMap((name) => matches.filter((city) => city.name === name)) },
      { label: 'All cities', cities: matches.filter((city) => !popular.includes(city.name)) },
    ];
  }, [cities, query]);
  const options = groups.flatMap((group) => group.cities);

  useLayoutEffect(() => {
    if (!open) return;
    const updatePlacement = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      const spaceBelow = Math.max(0, bottom - rect.bottom - 14);
      const spaceAbove = Math.max(0, rect.top - top - 14);
      const above = spaceBelow < 260 && spaceAbove > spaceBelow;
      const maxHeight = Math.min(440, above ? spaceAbove : spaceBelow);
      setPlacement((previous) => previous.above === above && previous.maxHeight === maxHeight ? previous : { above, maxHeight });
    };
    updatePlacement();
    window.addEventListener('resize', updatePlacement);
    window.addEventListener('scroll', updatePlacement, true);
    window.visualViewport?.addEventListener('resize', updatePlacement);
    window.visualViewport?.addEventListener('scroll', updatePlacement);
    return () => {
      window.removeEventListener('resize', updatePlacement);
      window.removeEventListener('scroll', updatePlacement, true);
      window.visualViewport?.removeEventListener('resize', updatePlacement);
      window.visualViewport?.removeEventListener('scroll', updatePlacement);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    search.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) { setOpen(false); onBlur(); }
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, onBlur]);

  function choose(city: CityDto) {
    onChange(city.name); onBlur(); setOpen(false); setQuery(''); setActive(0); trigger.current?.focus();
  }
  function close() { setOpen(false); setQuery(''); setActive(0); onBlur(); trigger.current?.focus(); }

  return <div ref={root} className="city-select">
    <button ref={trigger} id={id} type="button" className="field-control city-select-trigger" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} aria-invalid={error || undefined} onClick={() => { if (open) close(); else { setQuery(''); setActive(0); setOpen(true); } }}>
      <span className={selected ? '' : 'city-select-placeholder'}>{selected ? `${selected.name}, ${selected.state}` : `Choose ${kind === 'departure' ? 'departure' : 'destination'}`}</span><ChevronDown size={17} className={open ? 'city-select-chevron-open' : ''} />
    </button>
    {open && <div className={`city-select-popup ${placement.above ? 'city-select-popup-above' : ''}`} style={{ maxHeight: placement.maxHeight }} onBlur={(event) => { if (event.relatedTarget instanceof Node && !root.current?.contains(event.relatedTarget)) { setOpen(false); onBlur(); } }}>
      <p className="city-select-title">Choose your {kind} city</p>
      <div className="city-select-search"><Search size={17} aria-hidden="true" /><input ref={search} type="search" role="combobox" aria-label="Search cities" aria-expanded="true" aria-controls={`${id}-list`} aria-activedescendant={options[active] ? `${id}-option-${options[active].id}` : undefined} placeholder="Search cities..." value={query} onChange={(event) => { setQuery(event.target.value); setActive(0); }} onKeyDown={(event) => {
        if (event.key === 'Escape') { event.preventDefault(); close(); }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault(); const next = Math.max(0, Math.min(options.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1))); setActive(next);
          document.getElementById(`${id}-option-${options[next]?.id}`)?.scrollIntoView({ block: 'nearest' });
        }
        if (event.key === 'Enter') { event.preventDefault(); if (options[active]) choose(options[active]); }
      }} /></div>
      <div className="city-select-list" id={`${id}-list`} role="listbox" aria-label={`${kind} cities`}>
        {groups.map((group) => group.cities.length > 0 && <div key={group.label} role="group" aria-label={group.label}>
          <p className="city-select-group">{group.label === 'Popular cities' && <Star size={14} fill="currentColor" />}{group.label}</p>
          {group.cities.map((city) => { const index = options.findIndex((item) => item.id === city.id); return <button key={city.id} id={`${id}-option-${city.id}`} type="button" role="option" aria-selected={value === city.name} tabIndex={-1} className={`city-select-option ${value === city.name ? 'city-selected' : ''} ${query && active === index ? 'city-active' : ''}`} onClick={() => choose(city)}>
            <span className="city-select-icon"><BusFront size={16} strokeWidth={2} /></span><span className="city-select-name"><strong>{city.name}</strong><small>{city.state}</small></span>{value === city.name && <Check size={19} className="city-select-check" />}
          </button>; })}
        </div>)}
        {!options.length && <p className="city-select-empty">No cities found. Try another search.</p>}
      </div>
    </div>}
  </div>;
}
