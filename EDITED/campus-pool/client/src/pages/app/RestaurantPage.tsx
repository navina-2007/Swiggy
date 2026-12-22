import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Clock, MapPin, Minus, Plus, Search, Star } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ALGO_CONSTANTS } from '@shared/constants';
import type { BudgetCombo, MenuItem, Restaurant } from '@shared/types';
import { VegMarker } from '@/components/illustrations/CampusPoolArt';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { FoodImage } from '@/components/ui/FoodImage';
import { Badge, Button, Card, Input, Modal, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn, formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';

export const RestaurantPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { campus, pushToast } = useAppStore();
  const { items: cartItems, addItem, updateQty, setComboId } = useCartStore();

  const [menuQuery, setMenuQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('');
  const [customisingItem, setCustomisingItem] = useState<MenuItem | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const { data: restData, isLoading: restLoading } = useQuery({
    queryKey: ['restaurant', id, campus?.id],
    queryFn: () =>
      apiFetch<{ restaurant: Restaurant }>(`/api/restaurants/${id}?campus=${campus?.id || 'campus-1'}`),
    enabled: Boolean(id),
  });

  const { data: menuData, isLoading: menuLoading } = useQuery({
    queryKey: ['restaurant-menu', id],
    queryFn: () =>
      apiFetch<{ restaurantName: string; categories: string[]; items: MenuItem[]; combos: BudgetCombo[] }>(
        `/api/restaurants/${id}/menu`,
      ),
    enabled: Boolean(id),
  });

  const categories = menuData?.categories || [];

  useEffect(() => {
    if (categories.length > 0 && !activeCategory) {
      setActiveCategory(categories[0]);
    }
  }, [categories, activeCategory]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const cat = entry.target.getAttribute('data-cat');
            if (cat) setActiveCategory(cat);
          }
        }
      },
      { rootMargin: '-140px 0px -65% 0px' },
    );
    Object.values(sectionRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [categories]);

  const restaurant = restData?.restaurant;
  const allItems = menuData?.items || [];
  const filteredItems = allItems.filter(
    (it) =>
      !menuQuery.trim() ||
      it.name.toLowerCase().includes(menuQuery.toLowerCase()) ||
      it.description.toLowerCase().includes(menuQuery.toLowerCase()),
  );

  const cartRestaurants = new Set(cartItems.map((c) => c.restaurantId));
  const exceedsThreeRestaurants =
    restaurant && !cartRestaurants.has(restaurant.id) && cartRestaurants.size >= ALGO_CONSTANTS.MAX_PICKUPS_PER_TRIP;

  const openCustomise = (item: MenuItem) => {
    const defaults: Record<string, string[]> = {};
    for (const grp of item.options) {
      defaults[grp.name] = grp.required && grp.choices.length > 0 ? [grp.choices[0].label] : [];
    }
    setSelectedOptions(defaults);
    setCustomisingItem(item);
  };

  const computeCustomPrice = (item: MenuItem, opts: Record<string, string[]>) => {
    let total = item.price;
    for (const grp of item.options) {
      const chosen = opts[grp.name] || [];
      for (const lbl of chosen) {
        const ch = grp.choices.find((c) => c.label === lbl);
        if (ch) total += ch.priceDelta;
      }
    }
    return total;
  };

  const handleConfirmCustomAdd = () => {
    if (!customisingItem) return;
    if (exceedsThreeRestaurants) {
      pushToast({
        title: 'Max 3 restaurants per pooled batch',
        description: 'Checkout your current cart or switch to Solo delivery.',
        variant: 'warning',
      });
      return;
    }
    const price = computeCustomPrice(customisingItem, selectedOptions);
    addItem(customisingItem, 1, selectedOptions, price);
    pushToast({ title: `Added ${customisingItem.name}`, description: formatINR(price), variant: 'success' });
    setCustomisingItem(null);
  };

  if (restLoading || menuLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-52" />
        <Skeleton className="h-12" />
        <Skeleton className="h-32" />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p className="font-display font-bold">Restaurant not found</p>
        <Button onClick={() => navigate('/app')}>Back to Home</Button>
      </Card>
    );
  }

  return (
    <PageTransition className="space-y-5 pb-10">
      <button
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-primary cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      {/* Hero Banner with crisp gradient overlay */}
      <Card className="overflow-hidden">
        <div className="relative h-48 sm:h-56">
          <FoodImage
            src={restaurant.coverUrl}
            alt={restaurant.name}
            containerClassName="w-full h-full"
            overlayGradient
            priority
          />
          <div className="absolute bottom-4 left-4 right-4 text-white flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Badge variant="orange" className="bg-primary text-white border-none">{restaurant.region}</Badge>
                <Badge variant="success" className="bg-success text-white border-none">{restaurant.priceRange}</Badge>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold drop-shadow">{restaurant.name}</h1>
              <p className="text-xs sm:text-sm text-white/90">{restaurant.cuisines.join(' • ')}</p>
            </div>
            <span className="rounded-xl bg-white/95 text-charcoal px-3 py-1.5 text-xs font-bold flex items-center gap-1 shadow">
              <Star className="h-3.5 w-3.5 fill-warning text-warning" />
              {restaurant.rating.toFixed(1)} ({restaurant.reviewCount})
            </span>
          </div>
        </div>
        <div className="px-4 py-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground bg-surface">
          <span className="flex items-center gap-1 font-semibold">
            <Clock className="h-4 w-4 text-primary" /> {restaurant.prepTimeMin} min prep
          </span>
          <span className="flex items-center gap-1 font-semibold">
            <MapPin className="h-4 w-4 text-primary" /> {restaurant.distanceKm ?? 20} km from {campus?.shortName || 'campus'}
          </span>
          <VegMarker isVeg={restaurant.isVeg} />
          <span>{restaurant.isVeg ? '100% Pure Veg Kitchen' : 'Veg & Non-Veg (separate thermal bags)'}</span>
        </div>
      </Card>

      {/* Budget Combos for this restaurant */}
      {(menuData?.combos || []).length > 0 && (
        <div className="space-y-2.5">
          <h2 className="font-display text-base font-extrabold">Student Budget Combos</h2>
          <div className="grid md:grid-cols-2 gap-3">
            {menuData!.combos.map((combo) => (
              <Card key={combo.id} className="p-3.5 flex items-center gap-3 border-primary/30 bg-primary/5">
                <FoodImage src={combo.imageUrl} alt={combo.title} containerClassName="w-20 h-20 rounded-xl shrink-0" />
                <div className="flex-1 min-w-0">
                  <Badge variant="orange" className="text-[10px]">Under ₹{combo.tierCap}</Badge>
                  <p className="font-display font-bold text-sm truncate mt-1">{combo.title}</p>
                  <p className="text-xs text-primary font-extrabold">
                    {formatINR(combo.price)}{' '}
                    <span className="line-through text-muted-foreground font-normal">{formatINR(combo.originalPrice)}</span>
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setComboId(combo.id);
                    const first = combo.items[0];
                    if (!first) return;
                    addItem(
                      {
                        id: first.menuItemId,
                        restaurantId: combo.restaurantId,
                        restaurantName: combo.restaurantName,
                        category: 'Combo',
                        region: combo.region,
                        name: `${combo.title} (Combo)`,
                        description: combo.description,
                        price: combo.price,
                        isVeg: combo.isVeg,
                        imageUrl: combo.imageUrl,
                        options: [],
                      },
                      1,
                      {},
                      combo.price,
                    );
                    pushToast({ title: `Added ${combo.title}!`, variant: 'success' });
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </Card>
            ))}
          </div>
        </div>
      )}

      {exceedsThreeRestaurants && (
        <div role="alert" className="rounded-2xl border border-warning/40 bg-warning/15 p-3.5 flex items-center justify-between gap-3 text-xs font-semibold">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-warning shrink-0" />
            Cart already has {cartRestaurants.size} restaurants (max {ALGO_CONSTANTS.MAX_PICKUPS_PER_TRIP} per pooled trip).
          </span>
          <Button size="sm" variant="outline" onClick={() => navigate('/app/cart')}>
            View Cart
          </Button>
        </div>
      )}

      {/* Sticky Category Tabs + Search */}
      <div className="sticky top-14 md:top-0 z-20 bg-background/95 backdrop-blur py-2.5 space-y-2.5 border-b border-border/70">
        <div className="relative">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            value={menuQuery}
            onChange={(e) => setMenuQuery(e.target.value)}
            placeholder={`Search in ${restaurant.name}...`}
            className="pl-10"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setActiveCategory(cat);
                sectionRefs.current[cat]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer',
                activeCategory === cat ? 'bg-primary text-white' : 'bg-surface border border-border hover:border-primary/40',
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Menu Sections */}
      <div className="space-y-8">
        {categories.map((cat) => {
          const catItems = filteredItems.filter((i) => i.category === cat);
          if (catItems.length === 0) return null;
          return (
            <section
              key={cat}
              data-cat={cat}
              ref={(el) => {
                sectionRefs.current[cat] = el;
              }}
              className="space-y-3 scroll-mt-32"
            >
              <h2 className="font-display text-lg font-extrabold">{cat}</h2>
              <div className="grid md:grid-cols-2 gap-4">
                {catItems.map((item) => {
                  const matchingCartItems = cartItems.filter((c) => c.menuItemId === item.id);
                  const qtyInCart = matchingCartItems.reduce((a, b) => a + b.qty, 0);

                  return (
                    <Card key={item.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <VegMarker isVeg={item.isVeg} />
                          {item.isPopular && <Badge variant="orange">Bestseller</Badge>}
                          <Badge variant="neutral" className="text-[10px] py-0">{item.region}</Badge>
                        </div>
                        <h3 className="font-display font-bold text-sm sm:text-base">{item.name}</h3>
                        <p className="font-bold text-sm">{formatINR(item.price)}</p>
                        <p className="text-xs text-muted-foreground line-clamp-2">{item.description}</p>
                      </div>

                      <div className="flex flex-col items-center gap-2 shrink-0">
                        <FoodImage
                          src={item.imageUrl}
                          alt={item.name}
                          containerClassName="w-28 h-24 rounded-xl border border-border shadow-sm"
                        />
                        {qtyInCart > 0 ? (
                          <div className="inline-flex items-center gap-2 rounded-full bg-primary text-white px-2.5 py-1 text-xs font-bold">
                            <button
                              aria-label={`Decrease ${item.name}`}
                              onClick={() => updateQty(matchingCartItems[0].key, -1)}
                              className="p-0.5 cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-4 text-center">{qtyInCart}</span>
                            <button
                              aria-label={`Increase ${item.name}`}
                              onClick={() =>
                                item.options.length > 0
                                  ? openCustomise(item)
                                  : updateQty(matchingCartItems[0].key, 1)
                              }
                              className="p-0.5 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              item.options.length > 0
                                ? openCustomise(item)
                                : (() => {
                                    if (exceedsThreeRestaurants) {
                                      pushToast({ title: 'Max 3 restaurants per batch', variant: 'warning' });
                                      return;
                                    }
                                    addItem(item, 1, {}, item.price);
                                    pushToast({ title: `Added ${item.name}`, variant: 'success' });
                                  })()
                            }
                          >
                            <Plus className="h-3.5 w-3.5" /> Add
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Customisation Modal */}
      <Modal
        open={Boolean(customisingItem)}
        onOpenChange={(o) => !o && setCustomisingItem(null)}
        title={customisingItem?.name || 'Customise Dish'}
        description="Tailor portion, spice level, and add-ons."
      >
        {customisingItem && (
          <div className="space-y-5">
            {customisingItem.options.map((grp) => (
              <div key={grp.name} className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-display font-bold text-sm">{grp.name}</p>
                  <span className="text-[11px] text-muted-foreground">
                    {grp.required ? 'Required' : 'Optional'}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {grp.choices.map((ch) => {
                    const selected = (selectedOptions[grp.name] || []).includes(ch.label);
                    return (
                      <button
                        key={ch.label}
                        type="button"
                        onClick={() => {
                          setSelectedOptions((prev) => {
                            const cur = prev[grp.name] || [];
                            if (grp.multiSelect) {
                              return {
                                ...prev,
                                [grp.name]: selected ? cur.filter((x) => x !== ch.label) : [...cur, ch.label],
                              };
                            }
                            return { ...prev, [grp.name]: [ch.label] };
                          });
                        }}
                        className={cn(
                          'w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer',
                          selected ? 'border-primary bg-primary/10 text-primary' : 'border-border',
                        )}
                      >
                        <span>{ch.label}</span>
                        <span>{ch.priceDelta > 0 ? `+₹${ch.priceDelta}` : 'Free'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <Button size="lg" className="w-full" onClick={handleConfirmCustomAdd}>
              Add to Cart • {formatINR(computeCustomPrice(customisingItem, selectedOptions))}
            </Button>
          </div>
        )}
      </Modal>
    </PageTransition>
  );
};
