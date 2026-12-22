import { useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, GraduationCap, Search } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { Campus } from '@shared/types';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';

interface CollegePickerProps {
  value: string;
  onChange: (campusId: string) => void;
  error?: string;
  label?: string;
  id?: string;
}

export const CollegePicker: React.FC<CollegePickerProps> = ({
  value,
  onChange,
  error,
  label = 'Select your college',
  id = 'college-picker',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const { data } = useQuery({
    queryKey: ['campuses'],
    queryFn: () => apiFetch<{ campuses: Campus[] }>('/api/campuses'),
    staleTime: 60_000,
  });

  const campuses = data?.campuses || [];
  const selected = campuses.find((c) => c.id === value) || null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return campuses;
    return campuses.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q),
    );
  }, [campuses, query]);

  return (
    <div className="relative space-y-1.5">
      <label htmlFor={id} className="block text-xs font-bold">
        {label}
      </label>
      <button
        id={id}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'w-full flex items-center justify-between gap-2 rounded-xl border bg-background px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer',
          error ? 'border-danger' : 'border-border hover:border-primary/60',
          open && 'border-primary ring-2 ring-primary/20',
        )}
      >
        <span className="flex items-center gap-2 min-w-0">
          <GraduationCap className="h-4 w-4 text-primary shrink-0" />
          <span className="truncate font-medium">
            {selected ? `${selected.shortName} — ${selected.name}` : 'Search & select your college...'}
          </span>
        </span>
        <ChevronDown className={cn('h-4 w-4 text-muted-foreground shrink-0 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl border border-border bg-surface shadow-2xl p-2.5 space-y-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type college name or area..."
              className="w-full rounded-lg border border-border bg-background pl-8 pr-3 py-1.5 text-xs focus:border-primary focus:outline-none"
            />
          </div>
          <div className="max-h-52 overflow-y-auto space-y-1">
            {filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground px-2 py-2">No matching college found.</p>
            ) : (
              filtered.map((c) => {
                const isActive = c.id === value;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onChange(c.id);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={cn(
                      'w-full flex items-start justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors cursor-pointer',
                      isActive ? 'bg-primary/10 text-primary' : 'hover:bg-black/5 dark:hover:bg-white/5',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold leading-snug">{c.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {c.shortName} • {c.city} • {c.distanceFromCityKm} km
                      </p>
                    </div>
                    {isActive && <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
};
