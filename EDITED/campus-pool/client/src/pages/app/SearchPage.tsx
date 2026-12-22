import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Plus, Search as SearchIcon, SlidersHorizontal, Star, Trash2, TrendingUp, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ALL_REGIONS, CUISINE_OPTIONS, MULTI_CUISINE_REGION, TN_REGIONS } from '@shared/constants';
import type { MenuItem, Restaurant } from '@shared/types';
import { EmptyIllustration, VegMarker } from '@/components/illustrations/CampusPoolArt';
import { PageTransition } from '@/components/motion/MotionPrimitives';
import { FoodImage } from '@/components/ui/FoodImage';
import { Badge, Button, Card, Input, Modal, Skeleton } from '@/components/ui/Primitives';
import { apiFetch } from '@/lib/api';
import { cn, formatINR } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';

function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(query.trim().toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-primary/25 text-current rounded px-0.5">
        {text.slice(idx, idx + query.trim().length)}
      </mark>
      {text.slice(idx + query.trim().length)}
    </>
  );
}

export const SearchPage: React.FC = () => {
  const qc = useQueryClient();
  const { campus, user, pushToast } = useAppStore();
  const addItem = useCartStore((s) => s.addItem);

  const [rawQuery, setRawQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [showSuggest, setShowSuggest] = useState(false);
  const [tab, setTab] = useState<'dishes' | 'restaurants'>('dishes');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [region, setRegion] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [minRating, setMinRating] = useState(0);
  const [maxPrice, setMaxPrice] = useState(400);
  const [maxTime, setMaxTime] = useState(40);
  const [cuisine, setCuisine] = useState('');
  const [sort, setSort] = useState<'relevance' | 'price_asc' | 'rating' | 'fastest'>('relevance');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(rawQuery), 300);
    return () => clearTimeout(t);
  }, [rawQuery]);

  const { data: suggestData } = useQuery({
    queryKey: ['search-suggest', debouncedQuery],
    queryFn: () =>
      apiFetch<{
        dishes: Array<{ id: string; name: string; price: number; region: string; isVeg: boolean; restaurantId: string; restaurantName: string }>;
        restaurants: Array<{ id: string; name: string; region: string; rating: number }>;
        cuisines: string[];
        regions: string[];
        trending: string[];
      }>(`/api/search/suggest?q=${encodeURIComponent(debouncedQuery)}`),
  });

  const { data: recentData } = useQuery({
    queryKey: ['search-recent'],
    queryFn: () => apiFetch<{ recent: string[] }>('/api/search/recent'),
    enabled: Boolean(user),
  });

  const { data: resultsData, isLoading } = useQuery({
    queryKey: ['search-results', debouncedQuery, campus?.id, region, vegOnly, minRating, maxPrice, maxTime, cuisine, sort],
    queryFn: () => {
      const params = new URLSearchParams({
        q: debouncedQuery,
        campus: campus?.id || 'campus-1',
        region,
        veg: String(vegOnly),
        rating: String(minRating),
        maxPrice: String(maxPrice),
        maxTime: String(maxTime),
        cuisine,
        sort,
      });
      return apiFetch<{
        dishes: Array<MenuItem & { restaurantRating: number; prepTimeMin: number }>;
        restaurants: Restaurant[];
      }>(`/api/search?${params.toString()}`);
    },
  });

  const saveRecentSearch = async (term: string) => {
    if (!user || !term.trim()) return;
    try {
      await apiFetch('/api/search/recent', { method: 'POST', body: JSON.stringify({ query: term.trim() }) });
      qc.invalidateQueries({ queryKey: ['search-recent'] });
    } catch {
      // ignore
    }
  };

  const clearRecent = async () => {
    try {
      await apiFetch('/api/search/recent', { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: ['search-recent'] });
      pushToast({ title: 'Recent searches cleared' });
    } catch {
      // ignore
    }
  };

  const handleQuickAdd = (dish: MenuItem) => {
    addItem(dish, 1, {}, dish.price);
    pushToast({ title: `Added ${dish.name}`, description: dish.restaurantName, variant: 'success' });
  };

  const dishes = resultsData?.dishes || [];
  const restaurants = resultsData?.restaurants || [];

  return (
    <PageTransition className="space-y-5 pb-8">
      {/* Sticky Search Bar */}
      <div className="sticky top-14 md:top-0 z-20 bg-background/95 backdrop-blur pt-1 pb-3 border-b border-border/60 space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <SearchIcon className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={rawQuery}
              onFocus={() => setShowSuggest(true)}
              onBlur={() => setTimeout(() => setShowSuggest(false), 180)}
              onChange={(e) => setRawQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  saveRecentSearch(rawQuery);
                  setShowSuggest(false);
                }
              }}
              placeholder="Search Ambur biryani, kothu parotta, Kongu, Chettinad..."
              className="pl-10 pr-9"
              aria-label="Search dishes and restaurants"
            />
            {rawQuery && (
              <button
                aria-label="Clear search"
                onClick={() => setRawQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-current"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {showSuggest && debouncedQuery.trim().length > 0 && suggestData && (
              <Card className="absolute top-full left-0 right-0 mt-1.5 z-40 p-3 shadow-2xl space-y-3 max-h-80 overflow-y-auto">
                {suggestData.dishes.length > 0 && (
                  <div>
                    <p className="text-[11px] font-bold uppercase text-muted-foreground px-2 mb-1">Dishes</p>
                    {suggestData.dishes.map((d) => (
                      <button
                        key={d.id}
                        onMouseDown={() => {
                          setRawQuery(d.name);
                          saveRecentSearch(d.name);
                        }}
                        className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-primary/8 text-left text-sm cursor-pointer"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <VegMarker isVeg={d.isVeg} />
                          <HighlightText text={d.name} query={debouncedQuery} />
                        </span>
                        <span className="text-xs font-bold text-muted-foreground shrink-0">
                          {formatINR(d.price)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {suggestData.restaurants.length > 0 && (
                  <div>
                    <p className="text-[11px] font-bold uppercase text-muted-foreground px-2 mb-1">Restaurants</p>
                    {suggestData.restaurants.map((r) => (
                      <Link
                        key={r.id}
                        to={`/app/restaurants/${r.id}`}
                        className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-primary/8 text-sm"
                      >
                        <span>
                          <HighlightText text={r.name} query={debouncedQuery} />
                        </span>
                        <span className="text-xs font-semibold text-success">★ {r.rating}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            )}
          </div>

          <Button variant="outline" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Filters</span>
          </Button>
        </div>

        {/* Explore by Region Row (TN regions + separate Multi-cuisine pill) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {TN_REGIONS.map((reg) => (
            <button
              key={reg.id}
              onClick={() => setRegion(region === reg.id ? '' : reg.id)}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer',
                region === reg.id ? 'bg-primary text-white border-primary' : 'bg-surface border-border hover:border-primary/40',
              )}
            >
              {reg.label}
            </button>
          ))}
          <span className="h-4 w-px bg-border shrink-0" />
          <button
            onClick={() => setRegion(region === MULTI_CUISINE_REGION ? '' : MULTI_CUISINE_REGION)}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer',
              region === MULTI_CUISINE_REGION
                ? 'bg-charcoal text-white border-charcoal'
                : 'bg-surface border-border hover:border-primary/40',
            )}
          >
            {MULTI_CUISINE_REGION}
          </button>
        </div>

        {/* Quick Filter & Sort Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setVegOnly((v) => !v)}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer',
              vegOnly ? 'border-success bg-success/12 text-success' : 'border-border bg-surface',
            )}
          >
            Pure Veg
          </button>
          <button
            onClick={() => setMinRating((r) => (r === 4 ? 0 : 4))}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer',
              minRating === 4 ? 'border-primary bg-primary/12 text-primary' : 'border-border bg-surface',
            )}
          >
            Rated 4.0+
          </button>
          <select
            aria-label="Sort results"
            value={sort}
            onChange={(e) => setSort(e.target.value as any)}
            className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold cursor-pointer"
          >
            <option value="relevance">Sort: Relevance</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="rating">Top Rated</option>
            <option value="fastest">Fastest Prep</option>
          </select>
          {cuisine && (
            <button
              onClick={() => setCuisine('')}
              className="shrink-0 rounded-full bg-primary text-white px-3 py-1 text-xs font-semibold flex items-center gap-1"
            >
              {cuisine} <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Recent & Trending Searches */}
      {!debouncedQuery && (
        <div className="space-y-4">
          {(recentData?.recent?.length ?? 0) > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Recent Searches
                </span>
                <button onClick={clearRecent} className="text-xs font-semibold text-danger flex items-center gap-1 cursor-pointer">
                  <Trash2 className="h-3 w-3" /> Clear
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentData?.recent.map((q) => (
                  <button
                    key={q}
                    onClick={() => setRawQuery(q)}
                    className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium hover:border-primary/50 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-primary" /> Trending on Campus
            </span>
            <div className="flex flex-wrap gap-2">
              {(suggestData?.trending || ['Ambur Biryani', 'Kothu Parotta', 'Jigarthanda', 'Chicken Chettinad']).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setRawQuery(t);
                    saveRecentSearch(t);
                  }}
                  className="rounded-full bg-primary/10 text-primary px-3.5 py-1.5 text-xs font-bold hover:bg-primary/20 cursor-pointer"
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Result Tabs */}
      <div className="flex items-center gap-2 border-b border-border">
        <button
          onClick={() => setTab('dishes')}
          className={cn(
            'px-4 py-2.5 text-sm font-bold border-b-2 transition-colors cursor-pointer',
            tab === 'dishes' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground',
          )}
        >
          Dishes ({dishes.length})
        </button>
        <button
          onClick={() => setTab('restaurants')}
          className={cn(
            'px-4 py-2.5 text-sm font-bold border-b-2 transition-colors cursor-pointer',
            tab === 'restaurants' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground',
          )}
        >
          Restaurants ({restaurants.length})
        </button>
      </div>

      {/* Results List */}
      {isLoading ? (
        <div className="grid sm:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32" />)}
        </div>
      ) : tab === 'dishes' ? (
        dishes.length === 0 ? (
          <Card className="p-8 text-center space-y-3">
            <EmptyIllustration icon="search" />
            <p className="font-display font-bold">No dishes matched your filters</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setRawQuery('');
                setRegion('');
                setVegOnly(false);
                setMinRating(0);
                setMaxPrice(400);
                setCuisine('');
              }}
            >
              Reset all filters
            </Button>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {dishes.map((dish) => (
              <Card key={dish.id} className="p-4 flex gap-3.5 items-center justify-between">
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <VegMarker isVeg={dish.isVeg} />
                    <Badge variant="orange" className="text-[10px] py-0">{dish.region}</Badge>
                    <Link
                      to={`/app/restaurants/${dish.restaurantId}`}
                      className="text-xs font-semibold text-primary hover:underline truncate"
                    >
                      {dish.restaurantName}
                    </Link>
                  </div>
                  <h3 className="font-display font-bold text-sm sm:text-base truncate">
                    <HighlightText text={dish.name} query={debouncedQuery} />
                  </h3>
                  <p className="text-xs text-muted-foreground line-clamp-2">{dish.description}</p>
                  <div className="flex items-center gap-3 pt-1">
                    <span className="font-display font-extrabold text-sm">{formatINR(dish.price)}</span>
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {dish.prepTimeMin}m
                    </span>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-2 shrink-0">
                  <FoodImage
                    src={dish.imageUrl}
                    alt={dish.name}
                    containerClassName="w-24 h-20 rounded-xl border border-border"
                  />
                  <Button size="sm" variant="secondary" onClick={() => handleQuickAdd(dish)}>
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : restaurants.length === 0 ? (
        <Card className="p-8 text-center space-y-2">
          <EmptyIllustration icon="search" />
          <p className="font-display font-bold">No restaurants found</p>
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {restaurants.map((r) => (
            <Link key={r.id} to={`/app/restaurants/${r.id}`}>
              <Card className="overflow-hidden hover:border-primary/45 transition-all">
                <FoodImage src={r.coverUrl} alt={r.name} containerClassName="h-32 w-full" overlayGradient />
                <div className="p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm truncate">
                      <HighlightText text={r.name} query={debouncedQuery} />
                    </h3>
                    <Badge variant="success">
                      <Star className="h-3 w-3 fill-current" /> {r.rating}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="orange" className="text-[10px] py-0">{r.region}</Badge>
                    <p className="text-xs text-muted-foreground truncate">{r.cuisines.join(' • ')}</p>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {/* Filters Modal */}
      <Modal
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="Filter & Sort"
        description="Filter by region, diet, price, and prep time."
      >
        <div className="space-y-5">
          <label className="flex items-center justify-between text-sm font-semibold cursor-pointer">
            <span>Pure Vegetarian Only</span>
            <input
              type="checkbox"
              checked={vegOnly}
              onChange={(e) => setVegOnly(e.target.checked)}
              className="h-4 w-4 accent-[#FC8019]"
            />
          </label>

          <div className="space-y-2">
            <p className="text-xs font-bold">Region</p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_REGIONS.map((reg) => (
                <button
                  key={reg}
                  onClick={() => setRegion((prev) => (prev === reg ? '' : reg))}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer',
                    region === reg ? 'bg-primary text-white border-primary' : 'border-border',
                  )}
                >
                  {reg}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold mb-1.5">
              <span>Max Dish Price</span>
              <span className="text-primary">₹{maxPrice}</span>
            </div>
            <input
              type="range"
              min={80}
              max={500}
              step={20}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-[#FC8019]"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold">Cuisine</p>
            <div className="flex flex-wrap gap-1.5">
              {CUISINE_OPTIONS.map((c) => (
                <button
                  key={c}
                  onClick={() => setCuisine((prev) => (prev === c ? '' : c))}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer',
                    cuisine === c ? 'bg-primary text-white border-primary' : 'border-border',
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                setVegOnly(false);
                setRegion('');
                setMinRating(0);
                setMaxPrice(400);
                setMaxTime(40);
                setCuisine('');
              }}
            >
              Reset
            </Button>
            <Button className="flex-1" onClick={() => setFiltersOpen(false)}>
              Apply Filters
            </Button>
          </div>
        </div>
      </Modal>
    </PageTransition>
  );
};
