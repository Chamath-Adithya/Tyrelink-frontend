import React, { useRef, useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Zap, ArrowRight, Clock, AlertTriangle, Plus, Edit3 } from 'lucide-react';
import type { BrandInfo, CategoryInfo, PaymentMethodInfo, Product } from '../types';
import {
  getCampaignsData,
  isFlashSaleLive,
  isEditModeActive,
  subscribeAdmin,
  ADMIN_EVENT_CAMPAIGNS,
  getLivePaymentMethods,
  isPaymentMethodEnabled,
  subscribePaymentMethods,
  getLiveBrands,
  getLiveCategories,
  subscribeBrands,
  subscribeCategories,
  ADMIN_EVENT_PRODUCTS,
} from '../utils/adminStore';
import { fetchProducts } from '../services/productService';
import UnifiedProductCard from './UnifiedProductCard';

interface ProductCarouselProps {
  title: string;
  sinhalaTitle?: string;
  badge?: string;
  products: Product[];
  countdownTimer?: string;
}

export default function ProductCarousel({
  title,
  sinhalaTitle,
  badge = 'FLASH DEALS',
  products: initialProducts,
}: ProductCarouselProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const sectionRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [isRedGlow, setIsRedGlow] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLive, setIsLive] = useState(true);
  const [timeLeft, setTimeLeft] = useState<{ h: number; m: number; s: number } | null>({ h: 4, m: 35, s: 22 });
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodInfo[]>([]);
  const [brandsList, setBrandsList] = useState<BrandInfo[]>([]);
  const [categoriesList, setCategoriesList] = useState<CategoryInfo[]>([]);

  useEffect(() => {
    setPaymentMethods(getLivePaymentMethods());
    setBrandsList(getLiveBrands());
    setCategoriesList(getLiveCategories());
    const unsubPm = subscribePaymentMethods(setPaymentMethods);
    const unsubBr = subscribeBrands(setBrandsList);
    const unsubCat = subscribeCategories(setCategoriesList);
    const applyLiveProducts = (list: Product[]) => {
      if (badge === 'FLASH DEALS') {
        setProducts(list.filter((p) => p.isFlashDeal));
      } else {
        setProducts(list);
      }
    };
    fetchProducts()
      .then((res) => {
        if (Array.isArray(res?.products)) applyLiveProducts(res.products);
      })
      .catch(() => {});
    const onProductsUpdate = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (Array.isArray(detail)) applyLiveProducts(detail);
    };
    window.addEventListener(ADMIN_EVENT_PRODUCTS, onProductsUpdate);
    return () => {
      window.removeEventListener(ADMIN_EVENT_PRODUCTS, onProductsUpdate);
      unsubPm();
      unsubBr();
      unsubCat();
    };
  }, []);

  const kokoEnabled = isPaymentMethodEnabled(paymentMethods, 'koko');
  const payzyEnabled = isPaymentMethodEnabled(paymentMethods, 'payzy');

  // Calculate live countdown based on campaign schedule
  const syncCampaignStatus = () => {
    const adminActive = isEditModeActive();
    setIsAdmin(adminActive);

    if (badge === 'FLASH DEALS') {
      const cfg = getCampaignsData().flashSale;
      if (!cfg || !cfg.isActive) {
        setIsLive(false);
        const wrapper = document.getElementById('flash-deals-sticky-wrapper');
        if (wrapper && !adminActive) wrapper.style.display = 'none';
        return;
      }

      const now = Date.now();
      const start = cfg.startTime ? new Date(cfg.startTime).getTime() : NaN;
      const end = cfg.endTime ? new Date(cfg.endTime).getTime() : NaN;

      if ((!Number.isNaN(start) && now < start) || (!Number.isNaN(end) && now > end)) {
        setIsLive(false);
        const wrapper = document.getElementById('flash-deals-sticky-wrapper');
        if (wrapper && !adminActive) wrapper.style.display = 'none';
        return;
      }

      // Flash sale is actively live
      setIsLive(true);
      const wrapper = document.getElementById('flash-deals-sticky-wrapper');
      if (wrapper) wrapper.style.display = '';

      if (Number.isNaN(end)) {
        setTimeLeft(null);
        return;
      }

      const diff = Math.max(0, end - now);
      const totalSecs = Math.floor(diff / 1000);
      const h = Math.floor(totalSecs / 3600);
      const m = Math.floor((totalSecs % 3600) / 60);
      const s = totalSecs % 60;
      setTimeLeft({ h, m, s });
    }
  };

  useEffect(() => {
    syncCampaignStatus();
    const interval = badge === 'HOT' ? null : setInterval(syncCampaignStatus, 1000);

    const onCampaignChange = () => syncCampaignStatus();
    window.addEventListener(ADMIN_EVENT_CAMPAIGNS, onCampaignChange);

    const unsubAdmin = subscribeAdmin((s) => {
      setIsAdmin(Boolean(s?.editMode));
    });

    return () => {
      if (interval) clearInterval(interval);
      window.removeEventListener(ADMIN_EVENT_CAMPAIGNS, onCampaignChange);
      unsubAdmin();
    };
  }, [badge]);

  // Trigger smooth dark-to-red crossfade when the section enters the viewport
  // (re-run when visibility dependencies change so late-mounted sections still attach the observer)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    let timerId: ReturnType<typeof setTimeout> | null = null;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          // Smooth ignition into vivid racing red glow as user scrolls into Flash Deals
          if (timerId) clearTimeout(timerId);
          timerId = setTimeout(() => {
            setIsRedGlow(true);
          }, 120);
        } else {
          if (timerId) clearTimeout(timerId);
          setIsRedGlow(false);
        }
      },
      {
        threshold: 0.01,
        rootMargin: '0px 0px -20px 0px',
      }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (timerId) clearTimeout(timerId);
    };
  }, [badge, isLive, products.length, isAdmin]);

  const updateScrollState = () => {
    if (!scrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
    setCanScrollLeft(scrollLeft > 8);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 8);
  };

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = direction === 'left' ? -300 : 300;
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const pad = (n: number) => String(n).padStart(2, '0');

  // If Flash Deals is ended/inactive or has 0 products and user is NOT an admin, completely hide section
  if (badge === 'FLASH DEALS' && (!isLive || products.length === 0) && !isAdmin) {
    return null;
  }

  return (
    <section
      ref={sectionRef}
      className="relative w-full overflow-hidden rounded-none border-none bg-gradient-to-r from-red-700 via-brand-500 to-rose-600 py-10 sm:py-14 my-0 transition-colors duration-1000"
    >
      {/* Admin Notice if viewing inactive campaign */}
      {badge === 'FLASH DEALS' && !isLive && isAdmin && (
        <div className="relative z-20 max-w-[1680px] mx-auto px-4 mb-4">
            <div className="p-3 rounded-2xl bg-slate-950/90 border border-brand-500/50 text-brand-300 flex items-center justify-between text-xs">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-brand-400" />
                <strong>Flash Sale Inactive / Ended:</strong> Hidden from regular visitors. Visible only because you are in Admin Edit Mode.
              </span>
              <span className="font-mono text-[11px] text-slate-400">Schedule in top bar</span>
            </div>
          </div>
      )}
          <div className="absolute inset-0 tech-dot-grid-dark opacity-10 pointer-events-none" />

          {/* Seamless Zero-Line Dark Obsidian Crossfade Layer (luxuriously dissolves without any lines) */}
          <div
            className="absolute inset-0 z-0 pointer-events-none overflow-hidden"
            style={{
              opacity: isRedGlow ? 0 : 1,
              transition: 'opacity 1600ms cubic-bezier(0.16, 1, 0.3, 1)',
              willChange: 'opacity',
            }}
          >
            <div className="absolute inset-0 bg-[#090D16]">
              <div className="absolute inset-0 tech-dot-grid-dark opacity-25" />
              <div className="absolute -top-40 right-1/4 w-[500px] h-[500px] rounded-full blur-3xl bg-brand-500/15 pointer-events-none" />
              <div className="absolute -bottom-40 left-1/4 w-[500px] h-[500px] rounded-full blur-3xl bg-red-600/10 pointer-events-none" />
            </div>
          </div>

          {/* Header inside Safe Layout Container */}
          <div className="relative z-10 max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-left">
            <div className="space-y-2">
              {/* Flash badge with live countdown - Obsidian Dark Glass on Orange */}
              <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-950 text-[11px] font-black uppercase tracking-wider text-white border border-white/20 shadow-[0_8px_25px_rgba(0,0,0,0.35)] backdrop-blur-md">
                <Zap className="w-3.5 h-3.5 fill-amber-400 text-amber-400 animate-pulse shrink-0" />
                <span className="tracking-widest">{badge}</span>
                {timeLeft && (
                  <>
                    <span className="text-white/30 font-light">|</span>
                    <span className="font-mono text-amber-300 font-black tabular-nums tracking-wider text-xs">
                      {pad(timeLeft.h)}:{pad(timeLeft.m)}:{pad(timeLeft.s)}
                    </span>
                  </>
                )}
              </div>

              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white font-display tracking-tight leading-tight drop-shadow-[0_2px_12px_rgba(0,0,0,0.25)]">
                {title}
              </h2>
              {sinhalaTitle && (
                <p className="text-xs sm:text-sm text-white/90 font-sinhala font-medium drop-shadow-[0_1px_4px_rgba(0,0,0,0.2)]">
                  {sinhalaTitle}
                </p>
              )}
            </div>

            {/* Header Action Buttons (Admin in-section buttons + View All Deals) */}
            <div className="flex items-center gap-2.5 flex-wrap self-start sm:self-auto">
              {/* Admin In-Section Actions (Shown only when in Edit Mode) */}
              {badge === 'FLASH DEALS' && (
                <div className={`items-center gap-1.5 sm:gap-2 ${isAdmin ? 'inline-flex' : 'hidden'}`}>
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('tyrelink:open-flash-modal'))}
                    title="Select Existing Products for Flash Deals"
                    className="inline-flex items-center gap-1 px-3 py-1.5 sm:px-3.5 sm:py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-[11px] sm:text-xs font-black transition-all shadow-md hover:scale-105 active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[3]" />
                    <span>+ Pick Products</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('tyrelink:open-flash-modal'))}
                    title="Adjust Flash Sale Start/End Time & Schedule"
                    className="inline-flex items-center gap-1 px-3 py-1.5 sm:px-3.5 sm:py-2.5 rounded-xl bg-slate-950 hover:bg-black border border-brand-500/60 text-brand-300 text-[11px] sm:text-xs font-bold transition-all shadow-md hover:scale-105 active:scale-95 cursor-pointer backdrop-blur-md"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-brand-400" />
                    <span>Edit Schedule & Time</span>
                  </button>
                </div>
              )}

              {/* View all Deals Link - Obsidian Dark Pill Button */}
              <a
                href="/shop"
                className="inline-flex items-center gap-1.5 sm:gap-2.5 px-3.5 py-1.5 sm:px-5 sm:py-2.5 rounded-xl bg-slate-950 hover:bg-black text-white text-xs font-black transition-all border border-white/20 group shadow-[0_8px_25px_rgba(0,0,0,0.35)] hover:scale-105 active:scale-95 shrink-0 cursor-pointer"
              >
                <span>View All Deals</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-400 group-hover:translate-x-1 transition-transform" />
              </a>
            </div>
          </div>

          {/* Carousel Track Stage with Left & Right Floating Arrows (Hidden on mobile for native touch swiping) */}
          <div className="relative z-10 w-full max-w-[1440px] mx-auto group/stage">
            {/* Left Floating Arrow Key (Desktop only) */}
            <button
              onClick={() => scroll('left')}
              disabled={!canScrollLeft}
              className={`hidden absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-30 w-11 h-11 sm:w-12 sm:h-12 rounded-full items-center justify-center transition-all duration-300 border cursor-pointer backdrop-blur-md ${canScrollLeft
                ? 'bg-slate-950 hover:bg-black text-white border-white/30 shadow-[0_8px_30px_rgba(0,0,0,0.6)] hover:scale-110 active:scale-95 opacity-100'
                : 'bg-slate-950/40 text-white/20 border-white/5 opacity-0 pointer-events-none'
                }`}
              aria-label="Previous Flash Deals"
            >
              <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
            </button>

            {/* Right Floating Arrow Key (Desktop only) */}
            <button
              onClick={() => scroll('right')}
              disabled={!canScrollRight}
              className={`hidden absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-30 w-11 h-11 sm:w-12 sm:h-12 rounded-full items-center justify-center transition-all duration-300 border cursor-pointer backdrop-blur-md ${canScrollRight
                ? 'bg-slate-950 hover:bg-black text-white border-white/30 shadow-[0_8px_30px_rgba(0,0,0,0.6)] hover:scale-110 active:scale-95 opacity-100'
                : 'bg-slate-950/40 text-white/20 border-white/5 opacity-0 pointer-events-none'
                }`}
              aria-label="Next Flash Deals"
            >
              <ChevronRight className="w-5 h-5 stroke-[2.5]" />
            </button>

            {/* Flash Deals Container: Horizontal Side-to-Side Cards Grid */}
            <div
              ref={scrollRef}
              onScroll={updateScrollState}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 pb-4 pt-1 px-4 sm:px-6 lg:px-8 max-w-[1520px] mx-auto"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {products.map((product, i) => (
                <UnifiedProductCard
                  key={product.id}
                  product={product}
                  brandsList={brandsList}
                  categoriesList={categoriesList}
                  kokoEnabled={kokoEnabled}
                  payzyEnabled={payzyEnabled}
                  style={{ animationDelay: `${i * 60}ms` }}
                />
              ))}
            </div>
          </div>
        </section>
      );
}
