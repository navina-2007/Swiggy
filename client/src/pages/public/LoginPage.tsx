import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2, Sparkles } from 'lucide-react';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { FICTIONAL_COLLEGE_DISCLAIMER } from '@shared/constants';
import { loginSchema } from '@shared/schemas';
import { z } from 'zod';
import { CollegePicker } from '@/components/auth/CollegePicker';
import { CampusPoolLogo } from '@/components/illustrations/CampusPoolArt';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { Button, Card, Input, Modal } from '@/components/ui/Primitives';
import { apiFetch, ApiClientError } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';

type LoginFormValues = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { setAuth, pushToast } = useAppStore();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', campusId: 'campus-1', collegeIdNumber: '', rememberMe: true },
  });

  const campusId = watch('campusId') || 'campus-1';

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const res = await apiFetch<any>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setAuth({ user: res.user, profile: res.profile, campus: res.campus });
      pushToast({ title: `Welcome back, ${res.user.name.split(' ')[0]}!`, variant: 'success' });
      navigate(res.profile?.onboarded ? '/app' : '/onboarding');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to reach server. Please try again.');
      }
    }
  };

  const handleDemoLogin = async () => {
    setServerError(null);
    try {
      const res = await apiFetch<any>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'student@demo.com',
          password: 'demo1234',
          campusId,
          rememberMe: true,
        }),
      });
      setAuth({ user: res.user, profile: res.profile, campus: res.campus });
      pushToast({ title: 'Signed in with Demo Account', description: 'student@demo.com', variant: 'success' });
      navigate('/app');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Demo login failed');
    }
  };

  return (
    <div className="min-h-screen hero-gradient flex flex-col items-center justify-center px-4 py-10">
      <PageTransition className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-block">
            <CampusPoolLogo size={40} />
          </Link>
          <h1 className="font-display text-2xl font-extrabold mt-4">Welcome back, student!</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Log in to join your college&apos;s Main Gate batch
          </p>
        </div>

        <Card className="p-6 sm:p-8 space-y-5">
          <Button type="button" variant="secondary" className="w-full" onClick={handleDemoLogin}>
            <Sparkles className="h-4 w-4" />
            1-Click Demo Student Login (student@demo.com)
          </Button>

          <div className="relative flex items-center justify-center">
            <span className="h-px bg-border flex-1" />
            <span className="px-3 text-xs text-muted-foreground font-semibold">OR SIGN IN</span>
            <span className="h-px bg-border flex-1" />
          </div>

          {serverError && (
            <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs font-semibold text-danger">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <CollegePicker
              id="login-college"
              value={campusId}
              onChange={(cid) => setValue('campusId', cid, { shouldValidate: true })}
              error={errors.campusId?.message}
            />

            <div>
              <label htmlFor="login-roll" className="block text-xs font-bold mb-1.5">
                College ID / Roll Number (optional on login)
              </label>
              <Input
                id="login-roll"
                placeholder="e.g. SMIET22CS042"
                {...register('collegeIdNumber')}
              />
            </div>

            <div>
              <label htmlFor="login-email" className="block text-xs font-bold mb-1.5">
                Email address
              </label>
              <Input
                id="login-email"
                type="email"
                placeholder="you@college.edu.in"
                {...register('email')}
              />
              {errors.email && <p className="text-xs text-danger mt-1">{errors.email.message}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="text-xs font-bold">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  className="pr-10"
                  {...register('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-current"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-danger mt-1">{errors.password.message}</p>}
            </div>

            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
              <input type="checkbox" className="rounded accent-[#FC8019]" {...register('rememberMe')} />
              Keep me signed in for 7 days
            </label>

            <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Log In
            </Button>
          </form>

          <p className="text-center text-xs text-muted-foreground">
            New to Campus Pool?{' '}
            <Link to="/signup" className="font-bold text-primary hover:underline">
              Create student account
            </Link>
          </p>
        </Card>

        <p className="text-center text-[11px] text-muted-foreground">{FICTIONAL_COLLEGE_DISCLAIMER}</p>
      </PageTransition>

      <Modal
        open={forgotOpen}
        onOpenChange={setForgotOpen}
        title="Reset Password (Demo Flow)"
        description="Enter your student email and we'll send a reset link in demo mode."
      >
        <div className="space-y-4">
          <Input
            type="email"
            placeholder="student@demo.com"
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
          />
          <Button
            className="w-full"
            onClick={() => {
              setForgotOpen(false);
              pushToast({
                title: 'Reset link sent (Demo)',
                description: forgotEmail
                  ? `Mock reset instructions sent to ${forgotEmail}. Demo password: demo1234`
                  : 'Use student@demo.com / demo1234',
                variant: 'success',
              });
            }}
          >
            Send Reset Link
          </Button>
        </div>
      </Modal>
    </div>
  );
};
