import * as Accordion from '@radix-ui/react-accordion';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Bike,
  ChevronDown,
  Clock,
  Leaf,
  MapPin,
  Moon,
  Sparkles,
  Sun,
  TrendingDown,
  Users,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FICTIONAL_COLLEGE_DISCLAIMER } from '@shared/constants';
import { CampusPoolLogo } from '@/components/illustrations/CampusPoolArt';
import { CircularProgressRing, CountUpNumber } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';

const FAQS = [
  {
    q: 'How is Campus Pool different from regular food delivery?',
    a: 'Remote Chennai-region colleges sit 15–30 km outside city food hubs, so one solo trip for one order is not worth it. Campus Pool groups all orders from the SAME college and SAME slot (12:30 PM or 7:00 PM) into ONE batch served by ONE rider on ONE trip to the campus Main Gate.',
  },
  {
    q: 'How does the fee drop as the batch fills?',
    a: 'Every student starts at ₹49. As classmates from your college join the same slot, the fee drops automatically: ₹49 → ₹39 → ₹29 → ₹19 → ₹9 (with ₹5 off for Main Gate pickup). Delivery partners earn more per km because they carry multiple orders on one trip!',
  },
  {
    q: 'Can students from two different colleges share one batch?',
    a: 'Never. Every batch is strictly isolated to one college and one time slot. You choose your college at signup or login, and your Main Gate is the single pickup point.',
  },
  {
    q: 'Is my order data private from other students?',
    a: 'Yes! Batch screens only show anonymised labels like "Order #3". Your name, phone, college ID, voucher wallet, and order history are strictly private to your account.',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { theme, toggleTheme, user, setAuth, pushToast } = useAppStore();

  const [mockCount, setMockCount] = useState(5);
  useEffect(() => {
    const id = setInterval(() => {
      setMockCount((prev) => (prev >= 9 ? 4 : prev + 2));
    }, 2400);
    return () => clearInterval(id);
  }, []);

  const mockFee = mockCount >= 8 ? 9 : mockCount >= 6 ? 19 : 29;

  const [ordersPerWeek, setOrdersPerWeek] = useState(4);
  const [avgSoloFee, setAvgSoloFee] = useState(78);
  const monthlySavings = Math.max(0, Math.round(ordersPerWeek * 4.3 * (avgSoloFee - 14)));

  const handleInstantDemo = async () => {
    try {
      const res = await apiFetch<any>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'student@demo.com', password: 'demo1234', rememberMe: true }),
      });
      setAuth({ user: res.user, profile: res.profile, campus: res.campus });
      pushToast({ title: 'Signed in as Demo Student', description: 'SMIET • Main Gate batches live!', variant: 'success' });
      navigate('/app');
    } catch {
      navigate('/login');
    }
  };

  return (
    <div className="min-h-screen bg-background text-current">
      {/* Top Header */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-surface/85 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/">
            <CampusPoolLogo />
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              className="rounded-full p-2 border border-border hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-warning" /> : <Moon className="h-4 w-4" />}
            </button>
            {user ? (
              <Link to="/app">
                <Button size="sm">Open App</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="outline" size="sm">Log in</Button>
                </Link>
                <Link to="/signup">
                  <Button size="sm">Get started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="hero-gradient relative overflow-hidden border-b border-border">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-14 md:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-7 space-y-6"
          >
            <Badge variant="orange" className="px-3.5 py-1 text-xs">
              <Sparkles className="h-3.5 w-3.5" />
              Built for remote Chennai-region colleges (15–30 km out)
            </Badge>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
              Many orders.{' '}
              <span className="text-primary">1 rider.</span>{' '}
              1 trip to Main Gate.
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground max-w-xl leading-relaxed">
              Normal delivery skips far-away colleges because one trip for one order isn&apos;t worth it.
              Campus Pool groups orders from your college at <strong>12:30 PM</strong> and <strong>7:00 PM</strong>,
              cuts delivery fees from <strong>₹49 → ₹9</strong>, boosts rider earnings per km, and unlocks authentic Tamil Nadu food.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={() => navigate(user ? '/app' : '/signup')}>
                Get started free
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" onClick={handleInstantDemo}>
                See the demo (1-click)
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs font-semibold text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-primary" /> 5 Fictional Campuses
              </span>
              <span className="flex items-center gap-1.5">
                <Users className="h-4 w-4 text-success" /> Same College, Same Slot
              </span>
              <span className="flex items-center gap-1.5">
                <Leaf className="h-4 w-4 text-success" /> Regional TN + Multi-Cuisine
              </span>
            </div>
          </motion.div>

          {/* Animated Phone Mockup */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.1 }}
            className="lg:col-span-5 flex justify-center"
          >
            <div className="w-full max-w-[330px] rounded-[2.2rem] border-[6px] border-charcoal dark:border-zinc-700 bg-surface p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-bold text-primary">7:00 PM Main Gate Batch</span>
                <span className="rounded-full bg-success/15 text-success px-2 py-0.5 font-bold">
                  LIVE
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-2xl bg-background p-4 border border-border">
                <div>
                  <p className="text-xs text-muted-foreground">Current Pool Fee</p>
                  <p className="font-display text-3xl font-extrabold text-primary">
                    ₹{mockFee}
                  </p>
                  <p className="text-[11px] text-success font-semibold mt-0.5">
                    {mockCount} orders, 1 rider, 1 trip
                  </p>
                </div>
                <CircularProgressRing current={mockCount} total={10} size={68} strokeWidth={6} />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Restaurants in this trip
                </p>
                <div className="rounded-xl border border-border p-2.5 flex items-center justify-between text-xs font-semibold">
                  <span>Palar Leaf Ambur Biryani</span>
                  <span className="text-success">Order #1–#4</span>
                </div>
                <div className="rounded-xl border border-border p-2.5 flex items-center justify-between text-xs font-semibold">
                  <span>Vaigai Night Parotta Club</span>
                  <span className="text-success">{mockCount - 4} orders</span>
                </div>
              </div>

              <div className="rounded-xl bg-primary text-white text-center py-2.5 text-xs font-bold">
                {10 - mockCount} spots left • Drops at Main Gate
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Three-Sided Benefit Strip */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <Badge variant="orange">Win-Win-Win Model</Badge>
          <h2 className="font-display text-3xl font-extrabold mt-3">
            One smart trip helps all three sides
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              icon: TrendingDown,
              title: 'Students Save Big',
              desc: 'Fees drop ₹49 → ₹39 → ₹29 → ₹19 → ₹9 as classmates join the 12:30 PM or 7:00 PM slot. Plus budget combos under ₹99/₹149/₹199.',
            },
            {
              icon: Bike,
              title: 'Riders Earn More per km',
              desc: 'Instead of hauling one lonely meal 25 km, one partner delivers 6–10 pooled orders in one Dijkstra-optimised trip to the Main Gate.',
            },
            {
              icon: Clock,
              title: 'Restaurants Reach Remote Campuses',
              desc: 'Grouped batch demand makes far-away 2nd/3rd tier colleges profitable and serviceable for local Tamil Nadu kitchens and bakeries.',
            },
          ].map((item) => (
            <Card key={item.title} className="p-6 space-y-3 hover:border-primary/40 transition-all">
              <span className="h-11 w-11 rounded-2xl bg-primary/12 text-primary flex items-center justify-center">
                <item.icon className="h-5 w-5" />
              </span>
              <h3 className="font-display text-lg font-bold">{item.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Interactive Savings Calculator */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-8">
        <Card className="p-6 md:p-10 hero-gradient border-primary/20">
          <div className="grid md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-7 space-y-6">
              <div>
                <Badge variant="success">Student Savings Calculator</Badge>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold mt-2">
                  How much can you save this semester?
                </h2>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-sm font-semibold mb-1.5">
                    <label htmlFor="calc-orders">Orders per week</label>
                    <span className="text-primary font-bold">{ordersPerWeek} orders/wk</span>
                  </div>
                  <input
                    id="calc-orders"
                    type="range"
                    min={1}
                    max={14}
                    value={ordersPerWeek}
                    onChange={(e) => setOrdersPerWeek(Number(e.target.value))}
                    className="w-full accent-[#FC8019] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-sm font-semibold mb-1.5">
                    <label htmlFor="calc-fee">Usual solo delivery fee</label>
                    <span className="text-primary font-bold">₹{avgSoloFee}</span>
                  </div>
                  <input
                    id="calc-fee"
                    type="range"
                    min={49}
                    max={120}
                    step={5}
                    value={avgSoloFee}
                    onChange={(e) => setAvgSoloFee(Number(e.target.value))}
                    className="w-full accent-[#FC8019] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="md:col-span-5">
              <div className="rounded-2xl bg-surface border border-border p-6 text-center shadow-card space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Estimated Monthly Savings
                </p>
                <p className="font-display text-4xl sm:text-5xl font-extrabold text-success">
                  <CountUpNumber value={monthlySavings} prefix="₹" />
                </p>
                <p className="text-xs text-muted-foreground">
                  That&apos;s{' '}
                  <strong className="text-current">₹{(monthlySavings * 5).toLocaleString('en-IN')}</strong> saved per 5-month semester!
                </p>
                <div className="pt-3">
                  <Button className="w-full" onClick={handleInstantDemo}>
                    Try Live Demo Now
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* FAQ Accordion */}
      <section className="max-w-3xl mx-auto px-4 md:px-8 py-12">
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-center mb-6">
          Frequently Asked Questions
        </h2>
        <Accordion.Root type="single" collapsible className="space-y-3">
          {FAQS.map((f, idx) => (
            <Accordion.Item
              key={idx}
              value={`faq-${idx}`}
              className="rounded-2xl border border-border bg-surface overflow-hidden"
            >
              <Accordion.Header>
                <Accordion.Trigger className="w-full flex items-center justify-between gap-4 p-4 sm:p-5 text-left font-display font-bold text-sm sm:text-base hover:text-primary transition-colors group cursor-pointer">
                  <span>{f.q}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
                </Accordion.Trigger>
              </Accordion.Header>
              <Accordion.Content className="px-4 sm:px-5 pb-4 sm:pb-5 text-sm text-muted-foreground leading-relaxed">
                {f.a}
              </Accordion.Content>
            </Accordion.Item>
          ))}
        </Accordion.Root>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-surface mt-10">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <CampusPoolLogo size={26} />
          <p>{FICTIONAL_COLLEGE_DISCLAIMER}</p>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-primary">Login</Link>
            <Link to="/signup" className="hover:text-primary">Sign Up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
