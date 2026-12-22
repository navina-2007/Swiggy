import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, MapPin, Search } from 'lucide-react';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CUISINE_OPTIONS, FICTIONAL_COLLEGE_DISCLAIMER, type DietPreference } from '@shared/constants';
import type { Campus } from '@shared/types';
import { CampusPoolLogo } from '@/components/illustrations/CampusPoolArt';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Input } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, profile, setAuth, pushToast } = useAppStore();
  const [step, setStep] = useState(1);

  const [campusSearch, setCampusSearch] = useState('');
  const [campusId, setCampusId] = useState(profile?.campusId || 'campus-1');
  const [hostel, setHostel] = useState(profile?.hostel || 'Kurinji Boys Hostel A');
  const [room, setRoom] = useState(profile?.room || '204');
  const [phone, setPhone] = useState(user?.phone || '9840123456');
  const [diet, setDiet] = useState<DietPreference>(profile?.diet || 'veg');
  const [budgetMax, setBudgetMax] = useState(profile?.budgetMax || 300);
  const [cuisines, setCuisines] = useState<string[]>(
    profile?.cuisines?.length ? profile.cuisines : ['Biryani', 'South Indian'],
  );
  const [notifyBatchClosing, setNotifyBatchClosing] = useState(true);
  const [notifyFeeDrop, setNotifyFeeDrop] = useState(true);
  const [saving, setSaving] = useState(false);

  const { data } = useQuery({
    queryKey: ['campuses', campusSearch],
    queryFn: () => apiFetch<{ campuses: Campus[] }>(`/api/campuses?q=${encodeURIComponent(campusSearch)}`),
  });

  const toggleCuisine = (c: string) => {
    setCuisines((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const finishOnboarding = async (skipExtras = false) => {
    setSaving(true);
    try {
      const res = await apiFetch<any>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          campusId,
          hostel: hostel.trim() || 'Hostel A',
          room: room.trim() || '101',
          phone,
          diet,
          budgetMin: 80,
          budgetMax,
          cuisines: skipExtras ? [] : cuisines,
          notifyBatchClosing,
          notifyFeeDrop,
          notifyRiderUpdates: true,
          onboarded: true,
        }),
      });
      setAuth({ user: res.user, profile: res.profile, campus: res.campus });
      pushToast({ title: 'Campus profile ready!', description: 'Explore live pooled batches near you.', variant: 'success' });
      navigate('/app');
    } catch (err) {
      pushToast({
        title: 'Could not save profile',
        description: err instanceof Error ? err.message : 'Try again',
        variant: 'danger',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen hero-gradient flex flex-col items-center justify-center px-4 py-10">
      <PageTransition className="w-full max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <CampusPoolLogo size={32} />
          <span className="text-xs font-bold text-muted-foreground">Step {step} of 4</span>
        </div>

        <div className="grid grid-cols-4 gap-2" aria-label="Onboarding progress">
          {[1, 2, 3, 4].map((s) => (
            <div key={s} className={cn('h-2 rounded-full transition-colors', s <= step ? 'bg-primary' : 'bg-border')} />
          ))}
        </div>

        <Card className="p-6 sm:p-8 space-y-6">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-extrabold">Confirm your college campus</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  All pooled deliveries arrive at your college&apos;s single Main Gate pickup point.
                </p>
              </div>
              <div className="relative">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={campusSearch}
                  onChange={(e) => setCampusSearch(e.target.value)}
                  placeholder="Search college or area..."
                  className="pl-10"
                />
              </div>
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {(data?.campuses || []).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCampusId(c.id)}
                    className={cn(
                      'w-full flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer',
                      campusId === c.id ? 'border-primary bg-primary/8' : 'border-border hover:border-primary/40',
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <MapPin className="h-4 w-4 text-primary shrink-0 mt-1" />
                      <div>
                        <p className="font-display font-bold text-sm">{c.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.city} • {c.distanceFromCityKm} km from food hub
                        </p>
                      </div>
                    </div>
                    {campusId === c.id && (
                      <Badge variant="orange">
                        <Check className="h-3 w-3" /> Selected
                      </Badge>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-extrabold">Hostel & contact details</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Private to your account — never shared with other students in a batch.
                </p>
              </div>
              <div>
                <label htmlFor="ob-hostel" className="block text-xs font-bold mb-1.5">Hostel / Block Name</label>
                <Input id="ob-hostel" value={hostel} onChange={(e) => setHostel(e.target.value)} placeholder="Kurinji Boys Hostel A" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ob-room" className="block text-xs font-bold mb-1.5">Room No.</label>
                  <Input id="ob-room" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="304" />
                </div>
                <div>
                  <label htmlFor="ob-phone" className="block text-xs font-bold mb-1.5">Mobile Number</label>
                  <Input id="ob-phone" value={phone} maxLength={10} onChange={(e) => setPhone(e.target.value)} placeholder="9840123456" />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-extrabold">Diet & meal budget</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Veg and non-veg orders are packed in separate thermal bags.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { id: 'veg', label: 'Pure Veg' },
                    { id: 'non-veg', label: 'Non-Veg' },
                    { id: 'eggetarian', label: 'Eggetarian' },
                    { id: 'jain', label: 'Jain (No Onion/Garlic)' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDiet(d.id)}
                    className={cn(
                      'rounded-xl border p-3.5 text-sm font-semibold text-left transition-all cursor-pointer',
                      diet === d.id ? 'border-primary bg-primary/10 text-primary' : 'border-border hover:border-primary/40',
                    )}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <div>
                <div className="flex justify-between text-xs font-bold mb-2">
                  <label htmlFor="ob-budget">Typical per-meal budget</label>
                  <span className="text-primary">Up to ₹{budgetMax}</span>
                </div>
                <input
                  id="ob-budget"
                  type="range"
                  min={100}
                  max={600}
                  step={20}
                  value={budgetMax}
                  onChange={(e) => setBudgetMax(Number(e.target.value))}
                  className="w-full accent-[#FC8019]"
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-extrabold">Cravings & alerts</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Get notified when your 12:30 PM or 7:00 PM batch hits ₹9 delivery.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {CUISINE_OPTIONS.map((c) => {
                  const active = cuisines.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => toggleCuisine(c)}
                      className={cn(
                        'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                        active ? 'bg-primary text-white border-primary' : 'bg-surface border-border hover:border-primary/40',
                      )}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-2.5 pt-2 border-t border-border">
                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span>Notify me before slot cutoff (45 min)</span>
                  <input
                    type="checkbox"
                    checked={notifyBatchClosing}
                    onChange={(e) => setNotifyBatchClosing(e.target.checked)}
                    className="accent-[#FC8019] h-4 w-4"
                  />
                </label>
                <label className="flex items-center justify-between text-sm cursor-pointer">
                  <span>Notify me when delivery fee drops</span>
                  <input
                    type="checkbox"
                    checked={notifyFeeDrop}
                    onChange={(e) => setNotifyFeeDrop(e.target.checked)}
                    className="accent-[#FC8019] h-4 w-4"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
            {step > 1 ? (
              <Button type="button" variant="outline" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              {step >= 3 && (
                <Button type="button" variant="ghost" onClick={() => finishOnboarding(true)} disabled={saving}>
                  Skip for now
                </Button>
              )}
              {step < 4 ? (
                <Button type="button" onClick={() => setStep((s) => s + 1)}>
                  Next
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button type="button" onClick={() => finishOnboarding(false)} disabled={saving}>
                  Finish & Explore
                  <Check className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </Card>

        <p className="text-center text-[11px] text-muted-foreground">{FICTIONAL_COLLEGE_DISCLAIMER}</p>
      </PageTransition>
    </div>
  );
};
