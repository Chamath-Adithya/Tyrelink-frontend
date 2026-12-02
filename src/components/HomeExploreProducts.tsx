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
import { findBrandMeta, findCategoryMeta } from '../utils/taxonomyHelpers';
import type { BrandInfo, CategoryInfo, PaymentMethodInfo, Product } from '../types';
import '../styles/catalog-filters.css';

const INITIAL_BATCH = 10;
const LOAD_STEP = 5;

const CATEGORY_TABS = [
  { id: 'all', label: 'Shop tyres & tools', sinhala: 'සියලුම භාණ්ඩ' },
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
  const [allProducts, setAllProducts] = useState<Product[]>((productsData as unknown) as Product[]);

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
              <span>All Store Gear • සම්පූර්ණ එකතුව</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 font-display tracking-tight">
              Explore Tyres & Garage Equipment
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-sinhala mt-1">
              දිවයින පුරා එකම ගාස්තුවකට Cash on Delivery (COD) සහිත අපගේ සියලුම ටයර් සහ Garage Equipment එකම තැනින්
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
          {displayedProducts.map((product, idx) => {
            const kokoCount = product.kokoInstallmentCount || product.installmentCount || 3;
            const kokoMonthly = product.kokoInstallmentAmount || product.installmentAmount || Math.round(product.price / kokoCount);
            const isAdded = !!addedItemIds[product.id];
            const savings = product.originalPrice ? product.originalPrice - product.price : null;
            const tyreSize = product.specs?.['Tyre Size'] || product.specs?.['Size'] || product.specs?.['Rim Size'] || '';
            const vehicleFit = product.specs?.['Vehicle'] || '';

            return (
              <div
                key={product.id}
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (target.closest('a, button')) return;
                  window.location.href = `/product/${product.slug}`;
                }}
                className="product-card tyrelink-product-card bg-white w-full min-h-[168px] flex flex-row items-stretch p-3 sm:p-3.5 gap-3 sm:gap-4 rounded-2xl border border-slate-200 hover:border-[#e31b23]/70 transition-all duration-300 hover:-translate-y-1 text-left group relative overflow-hidden cursor-pointer select-none shadow-sm hover:shadow-xl"
              >
                {/* Left Side: Product Image Stage */}
                <a
                  href={`/product/${product.slug}`}
                  className="product-image-stage relative w-[115px] sm:w-[130px] rounded-xl overflow-hidden border border-slate-100 flex items-center justify-center p-2.5 cursor-pointer bg-[#f5f5f1] shrink-0"
                >
                  <img
                    src={product.featuredImage}
                    alt={product.title}
                    loading="lazy"
                    className="w-full h-full max-h-[120px] object-contain group-hover:scale-106 transition-transform duration-500 ease-out"
                  />

                  {/* Top Left Discount Badges */}
                  <div className="absolute top-1.5 left-1.5 flex flex-col gap-1 z-10 pointer-events-none">
                    {product.isFlashDeal && product.flashDealDiscount && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-[#e31b23] text-white shadow-sm">
                        -{product.flashDealDiscount}%
                      </span>
                    )}
                    {savings && savings > 0 && !product.isFlashDeal && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-sm">
                        Save Rs. {savings.toLocaleString('en-US')}
                      </span>
                    )}
                  </div>
                  {tyreSize && (
                    <span className="absolute bottom-1.5 left-1.5 z-10 pointer-events-none px-1.5 py-0.5 rounded-md bg-slate-900/85 text-white text-[9px] font-mono font-bold shadow-xs">
                      {tyreSize}
                    </span>
                  )}
                </a>

                {/* Right Side: Details, Price & Add to Cart */}
                <div className="flex-1 flex flex-col justify-between min-w-0 py-0.5">
                  <div>
                    {/* Brand & Category Badges + Spec Strip */}
                    {(() => {
                      const brandMeta = findBrandMeta(brandsList, product.brand);
                      const catMeta = findCategoryMeta(categoriesList, product.category);
                      const catLabel = catMeta?.name || product.category.replace(/-/g, ' ');
                      return (
                        <div className="flex items-center gap-1.5 mb-2 flex-nowrap">
                          <span className="taxonomy-product-mark taxonomy-product-logo" title={product.brand}>
                            {brandMeta?.image ? (
                              <img src={brandMeta.image} alt={product.brand} loading="lazy" />
                            ) : (
                              <span className="text-[10px] font-extrabold text-slate-800 uppercase tracking-wide truncate">{product.brand}</span>
                            )}
                          </span>
                          <span className="taxonomy-product-mark taxonomy-product-photo" title={catLabel}>
                            {catMeta?.image ? (
                              <img src={catMeta.image} alt={catLabel} loading="lazy" />
                            ) : (
                              <span className="text-[10px] font-bold text-slate-600 truncate">{catLabel}</span>
                            )}
                          </span>
                        </div>
                      );
                    })()}

                    {/* Title */}
                    <a
                      href={`/product/${product.slug}`}
                      className="block text-sm sm:text-[15px] font-extrabold text-slate-900 line-clamp-2 hover:text-brand-600 transition-colors leading-snug font-sans"
                    >
                      {product.title}
                    </a>
                  </div>

                  {/* Price & Compact Add to Cart Button */}
                  <div className="pt-2.5 mt-2 border-t border-slate-100 flex items-end justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-base sm:text-lg font-black text-[#e31b23] font-display tracking-tight leading-none">
                          Rs. {product.price.toLocaleString('en-US')}
                        </span>
                        {product.originalPrice && (
                          <span className="text-[10px] text-slate-400 line-through font-mono shrink-0">
                            Rs. {product.originalPrice.toLocaleString('en-US')}
                          </span>
                        )}
                      </div>

                      {(kokoEnabled || payzyEnabled) && (
                      <div className="flex items-center gap-1 text-[9px] text-slate-500 font-medium truncate mt-1">
                        <span className="truncate">
                          or {kokoEnabled ? '3×' : '4×'} <b className="text-slate-800 font-mono font-bold">Rs. {(kokoEnabled ? kokoMonthly : Math.round(product.price / (product.payzyInstallmentCount || 4))).toLocaleString('en-US')}</b>
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {kokoEnabled && (
                          <a href="https://paykoko.com/" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Pay with Koko">
                            <img src="/images/payments/koko-logo.png" alt="Koko" className="h-2.5 object-contain" />
                          </a>
                          )}
                          {kokoEnabled && payzyEnabled && <span className="text-slate-300 text-[9px]">/</span>}
                          {payzyEnabled && (
                          <a href="https://payzy.lk/" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Pay with PayZy">
                            <img src="/images/payments/payzy-logo.png" alt="PayZy" className="h-2 object-contain" />
                          </a>
                          )}
                        </div>
                      </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleQuickAddToCart(e, product)}
                      aria-label={`Add ${product.title} to cart`}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-xs ${isAdded
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#e31b23] hover:bg-red-700 text-white active:scale-95 hover:scale-105'
                        }`}
                    >
                      {isAdded ? <Check className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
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
