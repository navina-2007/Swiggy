import * as Accordion from '@radix-ui/react-accordion';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  Clock,
  FlaskConical,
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
import { CampusPoolLogo } from '@/components/illustrations/CampusPoolArt';
import { CircularProgressRing, CountUpNumber } from '@/components/motion/MotionPrimitives';
import { Badge, Button, Card } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';

const FAQS = [
  {
    q: 'How is Campus Pool different from regular food delivery?',
    a: 'Remote colleges sit 15–30 km outside city food hubs, making solo delivery fees ₹70–₹100+. Campus Pool aligns student demand into scheduled campus slots so 6–10 orders share one optimised multi-stop trip, dropping the fee down to ₹9.',
  },
  {
    q: 'Does my food get cold waiting for the batch?',
    a: 'No! Every batch has a strict 20-minute window cap and our clustering algorithm enforces a maximum 10-minute prep-time gap and at most 3 nearby restaurants per trip, with separate thermal bags for veg and non-veg orders.',
  },
  {
    q: 'What happens if too few students join my slot?',
    a: 'If a batch closes below the minimum size, your order automatically upgrades to Solo priority delivery with a fee refund notice — you are never stranded without food.',
  },
  {
    q: 'Can I split a hostel birthday or group order?',
    a: 'Yes! Create a Group Order invite link for your hostel floor, let friends add their own items, lock the cart, and split the bill equally or by custom amounts.',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { theme, toggleTheme, user, setAuth, pushToast } = useAppStore();

  // Animated phone mockup state cycling 4 -> 6 -> 8 -> 10
  const [mockCount, setMockCount] = useState(5);
  useEffect(() => {
    const id = setInterval(() => {
      setMockCount((prev) => (prev >= 9 ? 4 : prev + 2));
    }, 2400);
    return () => clearInterval(id);
  }, []);

  const mockFee = mockCount >= 8 ? 9 : mockCount >= 6 ? 19 : 29;

  // Savings calculator state
  const [ordersPerWeek, setOrdersPerWeek] = useState(4);
  const [avgSoloFee, setAvgSoloFee] = useState(75);
  const monthlySavings = Math.max(0, Math.round(ordersPerWeek * 4.3 * (avgSoloFee - 14)));

  const handleInstantDemo = async () => {
    try {
      const res = await apiFetch<any>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'student@demo.com', password: 'demo1234', rememberMe: true }),
      });
      setAuth({ user: res.user, profile: res.profile, campus: res.campus });
      pushToast({ title: 'Signed in as Demo Student (Rohan)', description: 'Welcome to SIT Valley!', variant: 'success' });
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
            <Link to="/demo-lab" className="hidden sm:inline-flex">
              <Button variant="ghost" size="sm">
                <FlaskConical className="h-4 w-4 text-primary" />
                Demo Lab
              </Button>
            </Link>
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
        {/* Floating inline SVG decorative accents */}
        <svg className="hidden lg:block absolute top-10 left-8 opacity-20 pointer-events-none" width="76" height="76" viewBox="0 0 80 80">
          <circle cx="40" cy="40" r="34" stroke="#FC8019" strokeWidth="3" strokeDasharray="8 6" fill="none" />
          <text x="40" y="50" textAnchor="middle" fontSize="30">🍲</text>
        </svg>
        <svg className="hidden lg:block absolute bottom-12 right-12 opacity-20 pointer-events-none" width="70" height="70" viewBox="0 0 80 80">
          <rect x="10" y="10" width="60" height="60" rx="20" fill="#1BA672" fillOpacity="0.2" />
          <text x="40" y="50" textAnchor="middle" fontSize="28">🛵</text>
        </svg>

        <div className="max-w-7xl mx-auto px-4 md:px-8 py-14 md:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-7 space-y-6"
          >
            <Badge variant="orange" className="px-3.5 py-1 text-xs">
              <Sparkles className="h-3.5 w-3.5" />
              Built exclusively for remote college campuses
            </Badge>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
              Order together.{' '}
              <span className="text-primary">Pay less.</span>{' '}
              Eat sooner.
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground max-w-xl leading-relaxed">
              Stop paying ₹80+ solo delivery fees for your hostel cravings. Campus Pool groups nearby student orders into time-slotted batches and routes one trip straight to your campus drop point—for as low as <strong className="text-current">₹9</strong>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={() => navigate(user ? '/app' : '/signup')}>
                Get started free
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" onClick={handleInstantDemo}>
                See the demo (1-click)
              </Button>
              <Link to="/demo-lab">
                <Button size="lg" variant="ghost" className="text-primary">
                  <FlaskConical className="h-4 w-4" />
                  Explore Algorithm Lab
                </Button>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs font-semibold text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-primary" /> 4 Remote Campuses
              </span>
              <span className="flex items-center gap-1.5">
                <Users className="h-4 w-4 text-success" /> 40+ Hostel Students
              </span>
              <span className="flex items-center gap-1.5">
                <Leaf className="h-4 w-4 text-success" /> Separate Veg & Non-Veg Bags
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
                <span className="font-bold text-primary">8:00 PM Dinner Batch</span>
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
                    Saving ₹{78 - mockFee} vs solo!
                  </p>
                </div>
                <CircularProgressRing current={mockCount} total={10} size={68} strokeWidth={6} />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Restaurants in this trip
                </p>
                <div className="rounded-xl border border-border p-2.5 flex items-center justify-between text-xs font-semibold">
                  <span>🍲 Nizam Shahi Biryani</span>
                  <span className="text-success">4 orders</span>
                </div>
                <div className="rounded-xl border border-border p-2.5 flex items-center justify-between text-xs font-semibold">
                  <span>🥞 Udupi Darshini Express</span>
                  <span className="text-success">{mockCount - 4} orders</span>
                </div>
              </div>

              <div className="rounded-xl bg-primary text-white text-center py-2.5 text-xs font-bold">
                {10 - mockCount} spots left • Drops at Main Hostel Gate
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Impact Stats Strip */}
      <section className="border-b border-border bg-surface">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { label: 'Lower delivery cost per order', value: 60, prefix: 'Up to ', suffix: '%' },
            { label: 'Fewer long-haul rider trips', value: 78, suffix: '%' },
            { label: 'Max batching wait window', value: 20, suffix: ' min' },
            { label: 'Lowest unlocked pool fee', value: 9, prefix: '₹' },
          ].map((stat) => (
            <div key={stat.label} className="text-center md:text-left">
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-primary">
                <CountUpNumber value={stat.value} prefix={stat.prefix} suffix={stat.suffix} />
              </p>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it Works */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <Badge variant="orange">How Campus Pool Works</Badge>
          <h2 className="font-display text-3xl font-extrabold mt-3">
            Three smart steps to ₹9 delivery
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              step: '01',
              icon: Clock,
              title: 'Pick your campus slot',
              desc: 'Choose 1:00 PM lunch, 4:30 PM chai, 8:00 PM dinner, or 10:30 PM midnight craving.',
            },
            {
              step: '02',
              icon: Users,
              title: 'Join a live batch',
              desc: 'Order from any compatible kitchen. Watch the fee drop from ₹49 → ₹29 → ₹19 → ₹9 as hostel-mates join.',
            },
            {
              step: '03',
              icon: TrendingDown,
              title: 'One optimised trip',
              desc: 'Our NN + 2-opt route engine sends one rider to pick up and drop at your hostel gate—track live on the map.',
            },
          ].map((item) => (
            <Card key={item.step} className="p-6 space-y-3 hover:border-primary/40 transition-all">
              <div className="flex items-center justify-between">
                <span className="h-11 w-11 rounded-2xl bg-primary/12 text-primary flex items-center justify-center">
                  <item.icon className="h-5 w-5" />
                </span>
                <span className="font-display text-2xl font-extrabold text-primary/25">{item.step}</span>
              </div>
              <h3 className="font-display text-lg font-bold">{item.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Interactive Savings Calculator */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-10">
        <Card className="p-6 md:p-10 hero-gradient border-primary/20">
          <div className="grid md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-7 space-y-6">
              <div>
                <Badge variant="success">Student Savings Calculator</Badge>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold mt-2">
                  How much can your hostel save this semester?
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
                    min={40}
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

      {/* Testimonials */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-14">
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-center mb-8">
          Loved by students across remote campuses
        </h2>
        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              name: 'Ananya Kulkarni',
              campus: 'SIT Valley • Hostel B',
              quote: 'We used to pay ₹85 delivery on a ₹140 dosa. With the 8 PM batch, our entire wing orders together for ₹9!',
            },
            {
              name: 'Vikram Patel',
              campus: 'DVEC Hills • Block C',
              quote: 'The Group Order link saved our hackathon night—12 people added momos and biryani from 3 spots in one pooled checkout.',
            },
            {
              name: 'Priya Nair',
              campus: 'ISAC Ridge • Library Gate',
              quote: 'Knowing the exact drop-point ETA and watching the rider climb the ridge road live makes late-night dinner stress-free.',
            },
          ].map((t) => (
            <Card key={t.name} className="p-6 space-y-4">
              <p className="text-sm leading-relaxed text-muted-foreground">&ldquo;{t.quote}&rdquo;</p>
              <div className="flex items-center gap-3 pt-2 border-t border-border">
                <img
                  src={`/api/art/avatar/${encodeURIComponent(t.name)}.svg`}
                  alt={t.name}
                  className="w-10 h-10 rounded-full"
                />
                <div>
                  <p className="font-display font-bold text-sm">{t.name}</p>
                  <p className="text-xs text-muted-foreground">{t.campus}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* FAQ Accordion */}
      <section className="max-w-3xl mx-auto px-4 md:px-8 py-10">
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
      <footer className="border-t border-border bg-surface mt-12">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <CampusPoolLogo size={26} />
          <p>Built for remote campus communities • Student-only pooled delivery simulator</p>
          <div className="flex items-center gap-4">
            <Link to="/demo-lab" className="hover:text-primary">Demo Lab</Link>
            <Link to="/login" className="hover:text-primary">Login</Link>
            <Link to="/signup" className="hover:text-primary">Sign Up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
