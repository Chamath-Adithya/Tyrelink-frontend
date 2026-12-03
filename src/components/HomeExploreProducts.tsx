import React, { useState, useMemo, useEffect } from 'react';
import {
  Boxes,
  ShoppingBag,
  ArrowRight,
  ArrowUp,
  Layers,
  Flame,
  CheckCircle2,
  Check
} from 'lucide-react';
import productsData from '@catalog/products';
import categoriesData from '@catalog/categories';
import { addToCart } from '../utils/cartStore';
import {
  getLivePaymentMethods,
  isPaymentMethodEnabled,
  subscribePaymentMethods,
  syncPaymentMethodsFromApi,
  getLiveBrands,
  getLiveCategories,
  subscribeBrands,
  subscribeCategories,
  ADMIN_EVENT_PRODUCTS,
} from '../utils/adminStore';
import { fetchProducts } from '../services/productService';
import UnifiedProductCard from './UnifiedProductCard';
import type { BrandInfo, CategoryInfo, PaymentMethodInfo, Product } from '../types';
import '../styles/catalog-filters.css';

const INITIAL_BATCH = 10;
const LOAD_STEP = 5;

const CATEGORY_TABS = [
  { id: 'all', label: 'Shop tyres & tools', sinhala: 'All Products' },
  ...categoriesData.map(c => ({
    id: c.id,
    label: c.name,
    sinhala: c.sinhalaName || c.name
  }))
];

export default function HomeExploreProducts() {
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodInfo[]>([]);
  const [brandsList, setBrandsList] = useState<BrandInfo[]>([]);
  const [categoriesList, setCategoriesList] = useState<CategoryInfo[]>(categoriesData as CategoryInfo[]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);

  useEffect(() => {
    setPaymentMethods(getLivePaymentMethods());
    syncPaymentMethodsFromApi().then(setPaymentMethods).catch(() => {});
    setBrandsList(getLiveBrands());
    setCategoriesList(getLiveCategories());
    fetchProducts()
      .then((res) => {
        if (Array.isArray(res?.products)) setAllProducts(res.products);
      })
      .catch(() => {});
    const onProductsUpdate = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (Array.isArray(detail)) setAllProducts(detail);
    };
    window.addEventListener(ADMIN_EVENT_PRODUCTS, onProductsUpdate);
    const unsubPm = subscribePaymentMethods(setPaymentMethods);
    const unsubBr = subscribeBrands(setBrandsList);
    const unsubCat = subscribeCategories(setCategoriesList);
    return () => {
      window.removeEventListener(ADMIN_EVENT_PRODUCTS, onProductsUpdate);
      unsubPm();
      unsubBr();
      unsubCat();
    };
  }, []);

  const kokoEnabled = isPaymentMethodEnabled(paymentMethods, 'koko');
  const payzyEnabled = isPaymentMethodEnabled(paymentMethods, 'payzy');
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_BATCH);
  const [addedItemIds, setAddedItemIds] = useState<Record<string, boolean>>({});

  // Filter products by selected category
  const filteredProducts = useMemo(() => {
    if (activeCategory === 'all') return allProducts;
    return allProducts.filter(p => p.category === activeCategory);
  }, [activeCategory, allProducts]);

  const displayedProducts = useMemo(() => {
    return filteredProducts.slice(0, visibleCount);
  }, [filteredProducts, visibleCount]);

  const hasMore = visibleCount < filteredProducts.length;
  const remainingCount = Math.max(0, filteredProducts.length - visibleCount);
  const progressPercent = Math.min(100, Math.round((displayedProducts.length / (filteredProducts.length || 1)) * 100));

  // Category counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allProducts.length };
    allProducts.forEach(p => {
      counts[p.category] = (counts[p.category] || 0) + 1;
    });
    return counts;
  }, [allProducts]);

  const handleCategoryChange = (catId: string) => {
    setActiveCategory(catId);
    setVisibleCount(INITIAL_BATCH);
  };

  const shopCatalogUrl = activeCategory !== 'all'
    ? `/shop?category=${encodeURIComponent(activeCategory)}#catalog-products`
    : '/shop#catalog-products';

  const handleQuickAddToCart = (e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();

    addToCart({
      id: product.id,
      slug: product.slug,
      title: product.title,
      price: product.price,
      image: product.featuredImage,
      brand: product.brand
    });

    setAddedItemIds(prev => ({ ...prev, [product.id]: true }));
    setTimeout(() => {
      setAddedItemIds(prev => ({ ...prev, [product.id]: false }));
    }, 2000);
  };

  return (
    <section id="explore-feed-section" className="py-12 border-t border-slate-200/80 reveal">

      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 border border-brand-200/80 text-brand-600 text-[11px] font-bold uppercase tracking-wider mb-2.5">
              <Layers className="w-3.5 h-3.5 text-brand-500" />
              <span>All Store Gear</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 font-display tracking-tight">
              Explore Tyres & Garage Equipment
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Explore our complete range of tyres and workshop equipment with islandwide Cash on Delivery (COD).
            </p>
          </div>

          {/* Live Counter Badge + All Products reset */}
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => handleCategoryChange('all')}
              aria-pressed={activeCategory === 'all'}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-[#20242a] text-white border-[#20242a]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
              }`}
            >
              All products
            </button>
            <div className="px-3.5 py-1.5 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center gap-2 text-xs font-mono">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-slate-500">Showing</span>
              <span className="font-bold text-slate-900">{displayedProducts.length}</span>
              <span className="text-slate-400">/</span>
              <span className="font-bold text-brand-600">{filteredProducts.length}</span>
              <span className="text-slate-500">Items</span>
            </div>
          </div>
        </div>

        {/* Category Cards Grid (matches /shop/ category strip) */}
        <div className="catalog-category-grid mb-8">
          {categoriesList.map((category) => {
            const isActive = activeCategory === category.id;
            const count = categoryCounts[category.id] ?? 0;
            const totalItems = categoryCounts.all ?? 0;
            return (
              <button
                key={category.id}
                type="button"
                className="taxonomy-category-card catalog-category-card"
                aria-pressed={isActive}
                onClick={() => handleCategoryChange(isActive ? 'all' : category.id)}
              >
                {category.image && (
                  <img className="taxonomy-card-photo" src={category.image} alt="" loading="lazy" />
                )}
                {isActive && (
                  <Check className="catalog-category-check !bg-[#c91525]" size={18} aria-hidden="true" />
                )}
                <span className="taxonomy-category-caption">
                  <strong>{category.name}</strong>
                  {totalItems > 0 && <small>{count} {count === 1 ? 'item' : 'items'}</small>}
                </span>
              </button>
            );
          })}
        </div>

        {/* Products Grid: Horizontal Side-to-Side Cards */}
        <div className="max-w-[1520px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {displayedProducts.map((product) => (
            <UnifiedProductCard
              key={product.id}
              product={product}
              brandsList={brandsList}
              categoriesList={categoriesList}
              kokoEnabled={kokoEnabled}
              payzyEnabled={payzyEnabled}
            />
          ))}
        </div>

        {/* Editorial Storefront Discovery Portal Banner */}
        {/* Clean Bold Hero CTA Button */}
        <div className="mt-14 mb-6 flex flex-col items-center justify-center text-center">
          {hasMore ? (
            <a
              href={shopCatalogUrl}
              className="w-full max-w-md sm:max-w-lg md:max-w-xl inline-flex items-center justify-between gap-4 px-6 sm:px-10 py-5 sm:py-6 rounded-2xl sm:rounded-xl bg-gradient-to-r from-brand-600 via-brand-500 to-red-500 hover:from-brand-500 hover:to-red-600 text-white font-black shadow-[0_20px_50px_-10px_rgba(237,28,36,0.35),0_8px_20px_rgba(0,0,0,0.08)] hover:shadow-[0_25px_60px_-10px_rgba(237,28,36,0.5)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 group cursor-pointer border-t border-white/30 border-b border-black/10"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="text-lg sm:text-2xl font-black tracking-tight text-white font-sans leading-normal">
                  Explore all products
                </span>
                <span className="inline-flex items-center justify-center px-3 py-1 rounded-xl bg-white/25 text-white text-xs sm:text-sm font-mono font-black tracking-wide shadow-sm">
                  +{remainingCount}
                </span>
              </div>

              <div className="w-11 h-11 sm:w-13 sm:h-13 rounded-xl sm:rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0 group-hover:translate-x-1.5 group-hover:bg-white/30 transition-all duration-300 shadow-inner">
                <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6 stroke-[3] text-white" />
              </div>
            </a>
          ) : (
            /* Finished Shop tyres & tools in Category */
            <div className="inline-flex items-center gap-3 px-6 py-4 rounded-2xl bg-white/80 backdrop-blur-md border border-white/90 shadow-sm text-slate-600 text-xs sm:text-sm font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>You have seen every product in this category.</span>
              <a
                href="/shop#catalog-products"
                className="text-brand-600 font-bold hover:underline ml-1 inline-flex items-center gap-1"
              >
                Visit the shop <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>

    </section>
  );
}
