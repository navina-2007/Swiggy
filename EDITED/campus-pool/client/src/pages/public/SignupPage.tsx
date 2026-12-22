import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { FICTIONAL_COLLEGE_DISCLAIMER } from '@shared/constants';
import { signupSchema } from '@shared/schemas';
import { z } from 'zod';
import { CollegePicker } from '@/components/auth/CollegePicker';
import { CampusPoolLogo } from '@/components/illustrations/CampusPoolArt';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { Button, Card, Input } from '@/components/ui/Primitives';
import { apiFetch, ApiClientError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

type SignupValues = z.infer<typeof signupSchema>;

function passwordStrength(pw: string): { score: number; label: string; color: string } {
  let s = 0;
  if (pw.length >= 6) s++;
  if (pw.length >= 9) s++;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (s <= 1) return { score: 1, label: 'Weak', color: 'bg-danger' };
  if (s === 2) return { score: 2, label: 'Fair', color: 'bg-warning' };
  if (s === 3) return { score: 3, label: 'Good', color: 'bg-info' };
  return { score: 4, label: 'Strong', color: 'bg-success' };
}

export const SignupPage: React.FC = () => {
  const navigate = useNavigate();
  const { setAuth, pushToast } = useAppStore();
  const [showPw, setShowPw] = useState(false);
  const [step, setStep] = useState<'FORM' | 'OTP'>('FORM');
  const [pendingEmail, setPendingEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [verifying, setVerifying] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', email: '', phone: '', password: '', campusId: '', collegeIdNumber: '' },
  });

  const pwValue = watch('password') || '';
  const campusId = watch('campusId') || '';
  const strength = passwordStrength(pwValue);

  const onSubmit = async (values: SignupValues) => {
    setServerError(null);
    try {
      const res = await apiFetch<any>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setAuth({ user: res.user, profile: res.profile, campus: res.campus });
      setPendingEmail(values.email);
      setStep('OTP');
      pushToast({ title: 'OTP sent!', description: 'Demo mode: any 6-digit code verifies your account.' });
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Signup failed.');
    }
  };

  const handleOtpChange = (idx: number, val: string) => {
    const clean = val.replace(/\D/g, '');
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = [...otpDigits];
      chars.forEach((c, i) => {
        if (idx + i < 6) next[idx + i] = c;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(5, idx + chars.length);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    if (clean && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpDigits.join('');
    if (code.length !== 6) {
      setServerError('Please enter all 6 digits.');
      return;
    }
    setVerifying(true);
    setServerError(null);
    try {
      await apiFetch('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: pendingEmail, otp: code }),
      });
      pushToast({ title: 'Student account verified!', variant: 'success' });
      navigate('/onboarding');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'OTP verification failed');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen hero-gradient flex flex-col items-center justify-center px-4 py-10">
      <PageTransition className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-block">
            <CampusPoolLogo size={40} />
          </Link>
          <h1 className="font-display text-2xl font-extrabold mt-4">
            {step === 'FORM' ? 'Create your student account' : 'Verify your 6-digit OTP'}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {step === 'FORM'
              ? 'Only students from the same college share a Main Gate batch'
              : `Enter any 6 digits for ${pendingEmail} (demo mode)`}
          </p>
        </div>

        <Card className="p-6 sm:p-8 space-y-5">
          {serverError && (
            <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs font-semibold text-danger">
              {serverError}
            </div>
          )}

          {step === 'FORM' ? (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <CollegePicker
                id="su-college"
                value={campusId}
                onChange={(cid) => setValue('campusId', cid, { shouldValidate: true })}
                error={errors.campusId?.message}
              />

              <div>
                <label htmlFor="su-roll" className="block text-xs font-bold mb-1.5">
                  College ID / Roll Number
                </label>
                <Input id="su-roll" placeholder="e.g. SMIET22CS042" {...register('collegeIdNumber')} />
                {errors.collegeIdNumber && (
                  <p className="text-xs text-danger mt-1">{errors.collegeIdNumber.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="su-name" className="block text-xs font-bold mb-1.5">Full name</label>
                <Input id="su-name" placeholder="Karthik Subramanian" {...register('name')} />
                {errors.name && <p className="text-xs text-danger mt-1">{errors.name.message}</p>}
              </div>

              <div>
                <label htmlFor="su-email" className="block text-xs font-bold mb-1.5">Student email</label>
                <Input id="su-email" type="email" placeholder="karthik@college.edu.in" {...register('email')} />
                {errors.email && <p className="text-xs text-danger mt-1">{errors.email.message}</p>}
              </div>

              <div>
                <label htmlFor="su-phone" className="block text-xs font-bold mb-1.5">10-digit Mobile</label>
                <Input id="su-phone" type="tel" placeholder="9840123456" maxLength={10} {...register('phone')} />
                {errors.phone && <p className="text-xs text-danger mt-1">{errors.phone.message}</p>}
              </div>

              <div>
                <label htmlFor="su-pw" className="block text-xs font-bold mb-1.5">Password</label>
                <div className="relative">
                  <Input
                    id="su-pw"
                    type={showPw ? 'text' : 'password'}
                    placeholder="At least 6 characters"
                    className="pr-10"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {pwValue && (
                  <div className="mt-2 space-y-1">
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((lvl) => (
                        <div
                          key={lvl}
                          className={cn(
                            'h-1.5 rounded-full transition-colors',
                            strength.score >= lvl ? strength.color : 'bg-border',
                          )}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] font-semibold text-muted-foreground">
                      Strength: {strength.label}
                    </p>
                  </div>
                )}
                {errors.password && <p className="text-xs text-danger mt-1">{errors.password.message}</p>}
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Continue to OTP
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-6">
              <div className="grid grid-cols-6 gap-2" role="group" aria-label="6-digit OTP input">
                {otpDigits.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      otpRefs.current[i] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    aria-label={`OTP digit ${i + 1}`}
                    value={digit}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                    className="h-12 w-full rounded-xl border border-border bg-background text-center font-display text-lg font-bold focus:border-primary focus:outline-none"
                  />
                ))}
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={verifying}>
                {verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Verify & Set Up Campus
              </Button>

              <button
                type="button"
                onClick={() => setOtpDigits(['1', '2', '3', '4', '5', '6'])}
                className="w-full text-center text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                Auto-fill demo OTP (123456)
              </button>
            </form>
          )}

          <p className="text-center text-xs text-muted-foreground">
            Already have an account?{' '}
            <Link to="/login" className="font-bold text-primary hover:underline">
              Log in
            </Link>
          </p>
        </Card>

        <p className="text-center text-[11px] text-muted-foreground">{FICTIONAL_COLLEGE_DISCLAIMER}</p>
      </PageTransition>
    </div>
  );
};
