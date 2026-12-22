import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Clock, LogOut, Moon, RotateCcw, Save, Sun, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FICTIONAL_COLLEGE_DISCLAIMER } from '@shared/constants';
import type { Campus, DemoControlsState, StudentProfile, User } from '@shared/types';
import { CountUpNumber, PageTransition } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card, Input, Modal } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { theme, toggleTheme, setAuth, clearAuth, setTimeFactor, setSimulateRider, pushToast } = useAppStore();

  const { data } = useQuery({
    queryKey: ['profile'],
    queryFn: () =>
      apiFetch<{
        user: User;
        profile: StudentProfile;
        campus: Campus | null;
        stats: { ordersCount: number; totalSaved: number; kmSaved: number; co2SavedKg: number };
      }>('/api/profile'),
  });

  const { data: campusesData } = useQuery({
    queryKey: ['campuses'],
    queryFn: () => apiFetch<{ campuses: Campus[] }>('/api/campuses'),
  });

  const { data: demoControls } = useQuery({
    queryKey: ['demo-controls'],
    queryFn: () => apiFetch<DemoControlsState>('/api/demo/controls'),
  });

  const [name, setName] = useState(data?.user?.name || '');
  const [phone, setPhone] = useState(data?.user?.phone || '');
  const [collegeIdNumber, setCollegeIdNumber] = useState(data?.profile?.collegeIdNumber || '');
  const [hostel, setHostel] = useState(data?.profile?.hostel || '');
  const [room, setRoom] = useState(data?.profile?.room || '');
  const [campusId, setCampusId] = useState(data?.profile?.campusId || 'campus-1');
  const [diet, setDiet] = useState(data?.profile?.diet || 'veg');
  const [clockInput, setClockInput] = useState('11:00');
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  React.useEffect(() => {
    if (data) {
      setName(data.user.name);
      setPhone(data.user.phone);
      setCollegeIdNumber(data.profile?.collegeIdNumber || '');
      setHostel(data.profile?.hostel || '');
      setRoom(data.profile?.room || '');
      setCampusId(data.profile?.campusId || 'campus-1');
      setDiet(data.profile?.diet || 'veg');
    }
  }, [data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<any>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, phone, collegeIdNumber, hostel, room, campusId, diet }),
      });
      setAuth({ user: res.user, profile: res.profile, campus: res.campus });
      qc.invalidateQueries({ queryKey: ['profile'] });
      qc.invalidateQueries({ queryKey: ['batches'] });
      qc.invalidateQueries({ queryKey: ['campus-slots'] });
      pushToast({ title: 'Profile updated!', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Failed to save', description: err instanceof Error ? err.message : '', variant: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        const res = await apiFetch<{ user: User }>('/api/profile/avatar', {
          method: 'POST',
          body: JSON.stringify({ avatarUrl: dataUrl }),
        });
        setAuth({ user: res.user, profile: data?.profile ?? null, campus: data?.campus ?? null });
        qc.invalidateQueries({ queryKey: ['profile'] });
        pushToast({ title: 'Avatar updated!', variant: 'success' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSetDemoClock = async (timeOfDay: string | null) => {
    try {
      await apiFetch<DemoControlsState>('/api/demo/clock', {
        method: 'POST',
        body: JSON.stringify(timeOfDay ? { timeOfDay } : { clockOverrideIso: null }),
      });
      qc.invalidateQueries({ queryKey: ['demo-controls'] });
      qc.invalidateQueries({ queryKey: ['campus-slots'] });
      qc.invalidateQueries({ queryKey: ['orders'] });
      pushToast({
        title: timeOfDay ? `Demo clock set to ${timeOfDay}` : 'Demo clock reset to real time',
        variant: 'success',
      });
    } catch {
      pushToast({ title: 'Could not update demo clock', variant: 'danger' });
    }
  };

  const handleToggleRiderSim = async (enabled: boolean, factor?: 1 | 10 | 60) => {
    try {
      const res = await apiFetch<DemoControlsState>('/api/demo/simulate-rider', {
        method: 'POST',
        body: JSON.stringify({ enabled, factor }),
      });
      setSimulateRider(res.simulateRider);
      setTimeFactor(res.timeFactor);
      qc.invalidateQueries({ queryKey: ['demo-controls'] });
      pushToast({
        title: enabled ? `Rider simulation ON (${res.timeFactor}x)` : 'Rider simulation paused',
        variant: 'success',
      });
    } catch {
      pushToast({ title: 'Could not update simulation toggle', variant: 'danger' });
    }
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    clearAuth();
    navigate('/login');
  };

  const handleResetDemo = async () => {
    await apiFetch('/api/demo/reset', { method: 'POST' });
    setTimeFactor(1);
    setSimulateRider(true);
    qc.invalidateQueries();
    pushToast({ title: 'Demo data reset!', description: 'Fresh Main Gate batches restored.', variant: 'success' });
  };

  const handleDeleteAccount = async () => {
    await apiFetch('/api/account', { method: 'DELETE' });
    clearAuth();
    navigate('/');
  };

  const stats = data?.stats;

  return (
    <PageTransition className="space-y-6 pb-12">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Profile &amp; Settings</h1>
          <p className="text-xs text-muted-foreground">{FICTIONAL_COLLEGE_DISCLAIMER}</p>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Pooled Orders', value: stats?.ordersCount ?? 0, suffix: '' },
          { label: 'Total ₹ Saved', value: stats?.totalSaved ?? 0, prefix: '₹' },
          { label: 'Rider Km Saved', value: stats?.kmSaved ?? 0, suffix: ' km' },
          { label: 'CO₂ Avoided', value: stats?.co2SavedKg ?? 0, suffix: ' kg' },
        ].map((st) => (
          <Card key={st.label} className="p-4">
            <p className="text-xs text-muted-foreground">{st.label}</p>
            <p className="font-display text-2xl font-extrabold text-primary mt-1">
              <CountUpNumber
                value={st.value}
                prefix={st.prefix}
                suffix={st.suffix}
                decimals={st.suffix?.includes('km') || st.suffix?.includes('kg') ? 1 : 0}
              />
            </p>
          </Card>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Edit Profile Form */}
        <Card className="lg:col-span-7 p-6 space-y-5">
          <div className="flex items-center gap-4">
            <div className="relative">
              <img
                src={data?.user?.avatarUrl || '/api/art/avatar/student.svg'}
                alt="Profile avatar"
                className="w-16 h-16 rounded-full object-cover border-2 border-primary/40"
              />
              <label
                htmlFor="avatar-upload"
                title="Upload & crop avatar"
                className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-primary text-white flex items-center justify-center cursor-pointer shadow"
              >
                <Camera className="h-3.5 w-3.5" />
                <input id="avatar-upload" type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
              </label>
            </div>
            <div>
              <h2 className="font-display font-bold text-lg">{data?.user?.name}</h2>
              <p className="text-xs text-muted-foreground">{data?.user?.email}</p>
              <Badge variant="orange" className="mt-1">{data?.profile?.tier || 'Bronze'} Student</Badge>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Full Name</label>
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Phone</label>
                <Input value={phone} maxLength={10} onChange={(e) => setPhone(e.target.value)} />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">College</label>
                <select
                  value={campusId}
                  onChange={(e) => setCampusId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm"
                >
                  {(campusesData?.campuses || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortName} — {c.name} ({c.distanceFromCityKm} km)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">College ID / Roll Number</label>
                <Input value={collegeIdNumber} onChange={(e) => setCollegeIdNumber(e.target.value)} placeholder="SMIET22CS042" />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Hostel / Block</label>
                <Input value={hostel} onChange={(e) => setHostel(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Room No.</label>
                <Input value={room} onChange={(e) => setRoom(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Diet</label>
                <select
                  value={diet}
                  onChange={(e) => setDiet(e.target.value as any)}
                  className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm"
                >
                  <option value="veg">Veg</option>
                  <option value="non-veg">Non-Veg</option>
                  <option value="eggetarian">Eggetarian</option>
                  <option value="jain">Jain</option>
                </select>
              </div>
            </div>

            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" /> Save Changes
            </Button>
          </form>
        </Card>

        {/* Appearance & Demo Controls (ONLY Demo clock + Simulate rider toggle) */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="p-5 space-y-4">
            <h2 className="font-display font-bold text-base">Appearance &amp; Demo controls</h2>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Dark Mode</span>
              <Button size="sm" variant="outline" onClick={toggleTheme}>
                {theme === 'dark' ? <Sun className="h-4 w-4 text-warning" /> : <Moon className="h-4 w-4" />}
                {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              </Button>
            </div>

            {/* Demo Clock */}
            <div className="pt-3 border-t border-border space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-primary" /> Demo clock
                </p>
                <Badge variant={demoControls?.clockOverrideIso ? 'orange' : 'neutral'}>
                  {demoControls?.demoNowIso
                    ? new Date(demoControls.demoNowIso).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Live'}
                </Badge>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: '11:00 AM', value: '11:00' },
                  { label: '12:00 PM', value: '12:00' },
                  { label: '5:30 PM', value: '17:30' },
                ].map((preset) => (
                  <Button
                    key={preset.value}
                    size="sm"
                    variant="outline"
                    onClick={() => handleSetDemoClock(preset.value)}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
              <div className="flex gap-2">
                <Input type="time" value={clockInput} onChange={(e) => setClockInput(e.target.value)} />
                <Button size="sm" variant="secondary" onClick={() => handleSetDemoClock(clockInput)}>
                  Set
                </Button>
                <Button size="sm" variant="ghost" onClick={() => handleSetDemoClock(null)}>
                  Live
                </Button>
              </div>
            </div>

            {/* Simulate rider toggle */}
            <div className="pt-3 border-t border-border space-y-2.5">
              <label className="flex items-center justify-between text-sm font-medium cursor-pointer">
                <span>Simulate rider</span>
                <input
                  type="checkbox"
                  checked={demoControls?.simulateRider ?? true}
                  onChange={(e) => handleToggleRiderSim(e.target.checked, demoControls?.timeFactor ?? 1)}
                  className="h-4 w-4 accent-[#FC8019]"
                />
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 10, 60] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => handleToggleRiderSim(demoControls?.simulateRider ?? true, f)}
                    className={cn(
                      'rounded-lg py-1.5 text-xs font-bold border transition-colors cursor-pointer',
                      (demoControls?.timeFactor ?? 1) === f
                        ? 'bg-primary text-white border-primary'
                        : 'border-border hover:border-primary/40',
                    )}
                  >
                    {f}x
                  </button>
                ))}
              </div>
            </div>

            <Button variant="outline" className="w-full" onClick={handleResetDemo}>
              <RotateCcw className="h-4 w-4" /> Reset Demo Database
            </Button>
          </Card>

          <Card className="p-5 space-y-3">
            <Button variant="outline" className="w-full" onClick={handleLogout}>
              <LogOut className="h-4 w-4" /> Log Out
            </Button>
            <Button variant="ghost" className="w-full text-danger" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-4 w-4" /> Delete Account
            </Button>
          </Card>
        </div>
      </div>

      <Modal
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete Student Account?"
        description="This permanently removes your profile, voucher history, rewards, and order history."
      >
        <div className="flex gap-2 justify-end">
          <Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
          <Button variant="danger" onClick={handleDeleteAccount}>Confirm Delete</Button>
        </div>
      </Modal>
    </PageTransition>
  );
};
