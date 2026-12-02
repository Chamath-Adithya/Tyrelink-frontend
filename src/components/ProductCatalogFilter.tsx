import React, { useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { buildProductSearchIndex } from '../utils/productSearch';
import '../styles/catalog-filters.css';
import {
  Search,
  SlidersHorizontal,
  X,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
  ChevronDown,
  Check,
  PackagePlus,
  Boxes,
  MessageCircle,
  Loader2,
  Edit3
} from 'lucide-react';
import productsData from '@catalog/products';
import ProductCardSkeleton from './ProductCardSkeleton';
import type { Product, PaymentMethodInfo, BrandInfo, CategoryInfo } from '../types';
import {
  getLiveProducts,
  ADMIN_EVENT_PRODUCTS,
  getLivePaymentMethods,
  subscribePaymentMethods,
  isPaymentMethodEnabled,
  getLiveBrands,
  getLiveCategories,
  subscribeBrands,
  subscribeCategories,
  syncBrandsFromApi,
  syncCategoriesFromApi,
} from '../utils/adminStore';
import { findBrandMeta, findCategoryMeta } from '../utils/taxonomyHelpers';
import { fetchProducts } from '../services/productService';

interface ProductCatalogFilterProps {
  initialCategory?: string;
  initialQuery?: string;
}

const BATCH_SIZE = 10;

const sortOptions = [
  { id: 'featured', label: 'Featured' },
  { id: 'price-asc', label: 'Price: low to high' },
  { id: 'price-desc', label: 'Price: high to low' },
  { id: 'discount', label: 'Biggest discount' },
];

const pricePresets = [
  { label: 'Up to Rs. 25,000', min: 0, max: 25000 },
  { label: 'Rs. 25,000–100,000', min: 25000, max: 100000 },
  { label: 'Rs. 100,000 and above', min: 100000, max: null },
];

export default function ProductCatalogFilter({
  initialCategory = 'all',
  initialQuery = ''
}: ProductCatalogFilterProps) {
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [priceRange, setPriceRange] = useState<[number, number | null]>([0, null]);
  const [minInput, setMinInput] = useState('');
  const [maxInput, setMaxInput] = useState('');
  const [priceError, setPriceError] = useState('');
  const [sortBy, setSortBy] = useState('featured');
  const [flashOnly, setFlashOnly] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [urlReady, setUrlReady] = useState(false);
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [isLoadingBatch, setIsLoadingBatch] = useState(false);
  const [products, setProducts] = useState<Product[]>(productsData as Product[]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodInfo[]>(() => getLivePaymentMethods());
  const [brandsList, setBrandsList] = useState<BrandInfo[]>(() => getLiveBrands());
  const [categoriesList, setCategoriesList] = useState<CategoryInfo[]>(() => getLiveCategories());
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    let edited = false;
    const cached = getLiveProducts();
    if (Array.isArray(cached)) setProducts(cached.filter(product => product.published !== false));
    fetchProducts().then(({ products }) => {
      if (active && !edited) setProducts(products.filter(product => product.published !== false));
    });

    const handleProductsUpdate = (event: Event) => {
      const updated = (event as CustomEvent<Product[]>).detail;
      if (!Array.isArray(updated)) return;
      edited = true;
      setProducts(updated.filter(product => product.published !== false));
    };
    window.addEventListener(ADMIN_EVENT_PRODUCTS, handleProductsUpdate);

    setPaymentMethods(getLivePaymentMethods());
    setBrandsList(getLiveBrands());
    setCategoriesList(getLiveCategories());
    const unsubPm = subscribePaymentMethods(setPaymentMethods);
    const unsubBr = subscribeBrands(setBrandsList);
    const unsubCat = subscribeCategories(setCategoriesList);
    void syncBrandsFromApi();
    void syncCategoriesFromApi();

    return () => {
      active = false;
      window.removeEventListener(ADMIN_EVENT_PRODUCTS, handleProductsUpdate);
      unsubPm();
      unsubBr();
      unsubCat();
    };
  }, []);
  const kokoEnabled = isPaymentMethodEnabled(paymentMethods, 'koko');
  const payzyEnabled = isPaymentMethodEnabled(paymentMethods, 'payzy');

  // Read a shared search before reflecting the controls back into the address bar.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSearchQuery(params.get('q') || initialQuery);
    setSelectedCategory(initialCategory === 'all' ? params.get('category') || 'all' : initialCategory);
    setSelectedBrands(params.get('brand')?.split(',').filter(Boolean) || []);
    const price = (key: string) => {
      const raw = params.get(key);
      return raw && /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : null;
    };
    const min = price('minPrice') ?? 0;
    const requestedMax = price('maxPrice');
    const max = requestedMax === null ? null : Math.max(min, requestedMax);
    setPriceRange([min, max]);
    setMinInput(min === 0 ? '' : String(min));
    setMaxInput(max === null ? '' : String(max));
    setSortBy(sortOptions.find(option => option.id === params.get('sort'))?.id ?? 'featured');
    setFlashOnly(params.get('flash') === '1');
    setUrlReady(true);
  }, [initialCategory, initialQuery]);

  useEffect(() => {
    if (!urlReady) return;
    setVisibleCount(BATCH_SIZE);
    const url = new URL(window.location.href);
    const filters: Record<string, string> = {
      q: searchQuery.trim(), category: selectedCategory === initialCategory ? '' : selectedCategory,
      brand: selectedBrands.join(','), minPrice: priceRange[0] > 0 ? String(priceRange[0]) : '',
      maxPrice: priceRange[1] === null ? '' : String(priceRange[1]), sort: sortBy === 'featured' ? '' : sortBy,
      flash: flashOnly ? '1' : '',
    };
    for (const [key, value] of Object.entries(filters)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }, [urlReady, initialCategory, searchQuery, selectedCategory, selectedBrands, priceRange, sortBy, flashOnly]);

  function chooseCategory(id: string) {
    if (initialCategory === 'all' || id === initialCategory) {
      setSelectedCategory(id);
      return;
    }
    const url = new URL(window.location.href);
    url.pathname = id === 'all' ? '/shop/' : `/category/${id}/`;
    url.searchParams.delete('category');
    window.location.assign(url);
  }

  const getBrandKey = useCallback((brand: string) => (
    findBrandMeta(brandsList, brand)?.id ?? brand.trim().toLowerCase()
  ), [brandsList]);
  const selectedBrandKeys = useMemo(() => new Set(selectedBrands.map(getBrandKey)), [selectedBrands, getBrandKey]);
  const searchIndex = useMemo(() => buildProductSearchIndex(products), [products]);
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const product of products) counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
    return counts;
  }, [products]);

  // Brand counts reflect the other filters, so shoppers can see the available combinations.
  const brandCandidates = useMemo(() => {
    const term = searchQuery.trim();
    const candidates = term ? searchIndex.search(term, products.length) : products;
    return candidates.filter(product => (
      (selectedCategory === 'all' || product.category === selectedCategory) &&
      product.price >= priceRange[0] &&
      (priceRange[1] === null || product.price <= priceRange[1]) &&
      (!flashOnly || product.isFlashDeal)
    ));
  }, [products, searchIndex, searchQuery, selectedCategory, priceRange, flashOnly]);

  const brandOptions = useMemo(() => {
    const options = new Map<string, { id: string; name: string; image?: string; count: number }>();
    for (const brand of brandsList) options.set(brand.id, { ...brand, count: 0 });
    for (const product of products) {
      const id = getBrandKey(product.brand);
      if (id && !options.has(id)) options.set(id, { id, name: product.brand, count: 0 });
    }
    for (const product of brandCandidates) {
      const option = options.get(getBrandKey(product.brand));
      if (option) option.count++;
    }
    return [...options.values()];
  }, [brandsList, products, brandCandidates, getBrandKey]);

  const filteredProducts = useMemo(() => {
    const list = brandCandidates.filter(product => (
      !selectedBrandKeys.size || selectedBrandKeys.has(getBrandKey(product.brand))
    ));
    switch (sortBy) {
      case 'price-asc': return list.sort((a, b) => a.price - b.price);
      case 'price-desc': return list.sort((a, b) => b.price - a.price);
      case 'discount': return list.sort((a, b) => (b.flashDealDiscount || 0) - (a.flashDealDiscount || 0));
      default: return searchQuery.trim() ? list : list.sort((a, b) => Number(Boolean(b.isBestSeller)) - Number(Boolean(a.isBestSeller)));
    }
  }, [brandCandidates, selectedBrandKeys, getBrandKey, sortBy, searchQuery]);

  // Sliced Visible Products for Progressive Step-by-Step Batch Loading
  const visibleProducts = useMemo(() => {
    return filteredProducts.slice(0, visibleCount);
  }, [filteredProducts, visibleCount]);

  // Pre-compute BNPL monthly installment prices in one pass — avoids N Math.round calls per render
  const bnplMap = useMemo(() => {
    const map: Record<string, { kokoCount: number; kokoAmount: number; payzyCount: number; payzyAmount: number }> = {};
    filteredProducts.forEach(p => {
      const kokoCount = p.kokoInstallmentCount || p.installmentCount || 3;
      const kokoAmount = p.kokoInstallmentAmount || p.installmentAmount || Math.round(p.price / kokoCount);
      const payzyCount = p.payzyInstallmentCount || 4;
      const payzyAmount = p.payzyInstallmentAmount || Math.round(p.price / payzyCount);
      map[p.id] = { kokoCount, kokoAmount, payzyCount, payzyAmount };
    });
    return map;
  }, [filteredProducts]);

  const hasMore = visibleCount < filteredProducts.length;

  // IntersectionObserver Sentinel for Progressive Smooth Infinite Loading
  useEffect(() => {
    if (!hasMore || isLoadingBatch || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setIsLoadingBatch(true);
          setTimeout(() => {
            setVisibleCount((prev) => Math.min(prev + BATCH_SIZE, filteredProducts.length));
            setIsLoadingBatch(false);
          }, 300); // Shimmer preview duration
        }
      },
      { rootMargin: '250px' }
    );

    if (sentinelRef.current) {
      observer.observe(sentinelRef.current);
    }

    return () => observer.disconnect();
  }, [hasMore, isLoadingBatch, filteredProducts.length]);

  const handleManualLoadMore = () => {
    setIsLoadingBatch(true);
    setTimeout(() => {
      setVisibleCount((prev) => Math.min(prev + BATCH_SIZE, filteredProducts.length));
      setIsLoadingBatch(false);
    }, 250);
  };

  function toggleBrand(brand: string) {
    const key = getBrandKey(brand);
    setSelectedBrands(prev => prev.some(value => getBrandKey(value) === key)
      ? prev.filter(value => getBrandKey(value) !== key)
      : [...prev, brand]);
  }

  function setBudget(min: number, max: number | null) {
    setPriceRange([min, max]);
    setMinInput(min === 0 ? '' : String(min));
    setMaxInput(max === null ? '' : String(max));
    setPriceError('');
  }

  function applyBudget(event: React.FormEvent) {
    event.preventDefault();
    const min = Number(minInput);
    const max = maxInput === '' ? null : Number(maxInput);
    if (!Number.isSafeInteger(min) || min < 0 || (max !== null && (!Number.isSafeInteger(max) || max < min))) {
      setPriceError('Enter whole rupee amounts and keep the maximum at or above the minimum.');
      return;
    }
    setBudget(min, max);
  }

  function clearAllFilters() {
    setSearchQuery('');
    setSelectedCategory(initialCategory);
    setSelectedBrands([]);
    setBudget(0, null);
    setSortBy('featured');
    setFlashOnly(false);
    setVisibleCount(BATCH_SIZE);
  }

  const currentCategoryName = categoriesList.find(category => category.id === selectedCategory)?.name;
  const categoryChanged = selectedCategory !== initialCategory;
  const isPriceFiltered = priceRange[0] > 0 || priceRange[1] !== null;
  const activeFilters = [
    ...(searchQuery.trim() ? [{ key: 'search', label: searchQuery.trim(), remove: () => setSearchQuery('') }] : []),
    ...(categoryChanged ? [{ key: 'category', label: currentCategoryName ?? selectedCategory, remove: () => chooseCategory(initialCategory) }] : []),
    ...[...selectedBrandKeys].map(key => ({
      key: `brand-${key}`,
      label: brandOptions.find(option => option.id === key)?.name ?? key,
      remove: () => toggleBrand(key),
    })),
    ...(isPriceFiltered ? [{ key: 'price', label: 'Price range', remove: () => setBudget(0, null) }] : []),
    ...(flashOnly ? [{ key: 'flash', label: 'Flash deals', remove: () => setFlashOnly(false) }] : []),
  ];
  const filtersCount = activeFilters.length;
  const catalogIsEmpty = products.length === 0;
  const categoryIsEmpty = !catalogIsEmpty && filtersCount === 0 && initialCategory !== 'all';
  const resultsLabel = `${filteredProducts.length} ${filteredProducts.length === 1 ? 'product' : 'products'}`;

  return (
    <div className="catalog-browser" id="catalog-filter-start">
      <div className="catalog-search">
        <Search size={20} aria-hidden="true" />
        <input
          type="search"
          aria-label="Search products by size, brand or name"
          value={searchQuery}
          onChange={event => setSearchQuery(event.target.value)}
          placeholder="Search size, brand or name"
        />
        {searchQuery && (
          <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">
            <X size={19} aria-hidden="true" />
          </button>
        )}
      </div>

      <section className="catalog-categories" aria-labelledby="catalog-categories-title">
        <div className="catalog-section-heading">
          <h2 id="catalog-categories-title">Shop by category</h2>
          <button className="catalog-text-action" type="button" onClick={() => chooseCategory('all')} aria-pressed={selectedCategory === 'all'}>
            All products
          </button>
        </div>
        <div className="catalog-category-grid">
          {categoriesList.map(category => {
            const count = categoryCounts.get(category.id) ?? 0;
            return (
              <button
                key={category.id}
                type="button"
                className="taxonomy-category-card catalog-category-card"
                aria-pressed={selectedCategory === category.id}
                onClick={() => chooseCategory(category.id)}
              >
                {category.image && <img className="taxonomy-card-photo" src={category.image} alt="" loading="lazy" />}
                {selectedCategory === category.id && <Check className="catalog-category-check" size={18} aria-hidden="true" />}
                <span className="taxonomy-category-caption">
                  <strong>{category.name}</strong>
                  {!catalogIsEmpty && <small>{count} {count === 1 ? 'product' : 'products'}</small>}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="catalog-workspace">
        <button
          className="catalog-filter-toggle"
          type="button"
          aria-expanded={mobileFiltersOpen}
          aria-controls="catalog-filter-panel"
          onClick={() => setMobileFiltersOpen(open => !open)}
        >
          <SlidersHorizontal size={18} aria-hidden="true" />
          <span>Filters{filtersCount ? ` (${filtersCount})` : ''}</span>
          <ChevronDown className="catalog-filter-chevron" size={18} aria-hidden="true" />
        </button>

        <aside className={`catalog-sidebar${mobileFiltersOpen ? ' is-open' : ''}`} id="catalog-filter-panel" aria-label="Catalog filters">
          <section aria-labelledby="catalog-brands-title">
            <div className="catalog-section-heading">
              <h3 id="catalog-brands-title">Brands</h3>
              {selectedBrands.length > 0 && (
                <button type="button" className="catalog-text-action" onClick={() => setSelectedBrands([])}>Clear brands</button>
              )}
            </div>
            <div className="catalog-brand-grid">
              {brandOptions.map(brand => {
                const selected = selectedBrandKeys.has(brand.id);
                return (
                  <button key={brand.id} className="catalog-brand-tile" type="button" aria-pressed={selected} onClick={() => toggleBrand(brand.id)}>
                    <span className="catalog-brand-art">
                      {brand.image ? <img src={brand.image} alt="" loading="lazy" /> : <span>{brand.name}</span>}
                      {selected && <Check className="catalog-brand-check" size={15} aria-hidden="true" />}
                    </span>
                    <span className="catalog-brand-label">
                      <span>{brand.name}</span>
                      {!catalogIsEmpty && <span className="catalog-brand-count" aria-label={`${brand.count} products`}>{brand.count}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
          <section aria-labelledby="catalog-price-title">
            <div className="catalog-section-heading">
              <h3 id="catalog-price-title">Price in Rs.</h3>
              {isPriceFiltered && <button className="catalog-text-action" type="button" onClick={() => setBudget(0, null)}>Reset price</button>}
            </div>
            <form className="catalog-budget" onSubmit={applyBudget}>
              <label>Min price
                <input type="number" min="0" step="1" inputMode="numeric" placeholder="0" value={minInput} onChange={event => { setMinInput(event.target.value); setPriceError(''); }} />
              </label>
              <label>Max price
                <input type="number" min="0" step="1" inputMode="numeric" placeholder="Any" value={maxInput} onChange={event => { setMaxInput(event.target.value); setPriceError(''); }} />
              </label>
              {priceError && <p className="catalog-budget-error" role="alert">{priceError}</p>}
              <button className="catalog-budget-apply" type="submit">Apply price</button>
            </form>
            <div className="catalog-price-presets" aria-label="Quick price ranges">
              {pricePresets.map(preset => (
                <button key={preset.label} type="button" aria-pressed={priceRange[0] === preset.min && priceRange[1] === preset.max}
                  onClick={() => setBudget(preset.min, preset.max)}>{preset.label}</button>
              ))}
            </div>
          </section>
          <label className="catalog-deal-filter">
            <input type="checkbox" checked={flashOnly} onChange={event => setFlashOnly(event.target.checked)} />
            Flash deals only
          </label>
          <a className="catalog-show-results" href="#catalog-products" onClick={() => setMobileFiltersOpen(false)}>View results</a>
        </aside>

        <section id="catalog-products" className="catalog-results" aria-labelledby="catalog-results-title">
          <div className="catalog-results-header">
            <div>
              <h2 id="catalog-results-title">{currentCategoryName ?? 'All products'}</h2>
              <p role="status" aria-live="polite">{resultsLabel}</p>
            </div>
            <label className="catalog-sort">
              Sort by
              <select value={sortBy} onChange={event => setSortBy(event.target.value)}>
                {sortOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
            </label>
          </div>
          {filtersCount > 0 && (
            <div className="catalog-active-filters" aria-label="Active filters">
              {activeFilters.map(({ key, label, remove }) => (
                <button key={key} type="button" onClick={remove} aria-label={`Remove filter: ${label}`}>
                  {label} <X size={14} aria-hidden="true" />
                </button>
              ))}
              <button className="catalog-text-action" type="button" onClick={clearAllFilters}>
                <RotateCcw size={15} aria-hidden="true" /> Clear filters
              </button>
            </div>
          )}

          {filteredProducts.length > 0 ? (
            <div className="space-y-8">
              <div className="catalog-product-grid">
                {visibleProducts.map((product, idx) => {
                  const bnpl = bnplMap[product.id] ?? {
                    kokoCount: product.kokoInstallmentCount || product.installmentCount || 3,
                    kokoAmount: product.kokoInstallmentAmount || product.installmentAmount || Math.round(product.price / 3),
                    payzyCount: product.payzyInstallmentCount || 4,
                    payzyAmount: product.payzyInstallmentAmount || Math.round(product.price / 4),
                  };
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
                      style={{ animationDelay: `${(idx % 8) * 60}ms` }}
                      className="catalog-card product-card tyrelink-product-card bg-white w-full min-h-[168px] flex flex-row items-stretch p-3 sm:p-3.5 gap-3 sm:gap-4 group relative text-left rounded-2xl border border-slate-200 hover:border-[#e31b23]/70 transition-all duration-300 hover:-translate-y-1 overflow-hidden animate-[fadeIn_0.45s_ease_both] cursor-pointer select-none shadow-sm hover:shadow-xl"
                    >
                      {/* Admin Quick Edit Button */}
                      <button
                        type="button"
                        className="admin-edit-badge hidden z-30 absolute top-2 right-2 px-2 py-0.5 rounded-full bg-slate-900/95 text-brand-300 border border-brand-500/60 shadow-lg text-[10px] font-bold items-center gap-1 hover:scale-105 active:scale-95 transition-all cursor-pointer backdrop-blur-md"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          window.dispatchEvent(new CustomEvent('tyrelink:edit-product', { detail: { product } }));
                        }}
                      >
                        <Edit3 className="w-3 h-3 text-brand-400" />
                        <span>Edit</span>
                      </button>

                      {/* Left Side: Product Image Stage */}
                      <a
                        href={`/product/${product.slug}`}
                        className="product-image-stage relative w-[115px] sm:w-[130px] rounded-xl overflow-hidden border border-slate-100 flex items-center justify-center p-2.5 bg-[#f5f5f1] shrink-0"
                      >
                        <img
                          src={product.featuredImage}
                          alt={product.title}
                          loading="lazy"
                          className="w-full h-full max-h-[120px] object-contain group-hover:scale-106 transition-transform duration-500 ease-out"
                        />

                        {/* Badges */}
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

                      {/* Right Side: Details, Price & Action */}
                      <div className="flex-1 flex flex-col justify-between min-w-0 py-0.5">
                        <div>
                          {(() => {
                            const brandMeta = findBrandMeta(brandsList, product.brand);
                            const catMeta = findCategoryMeta(categoriesList, product.category);
                            const catLabel = catMeta?.name || product.category.replace(/-/g, ' ');
                            return (
                              <div className="flex items-center gap-1.5 mb-2 flex-nowrap pr-12">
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

                          <a href={`/product/${product.slug}`} className="block">
                            <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 line-clamp-2 group-hover:text-brand-600 transition-colors leading-snug font-sans">
                              {product.title}
                            </h3>
                          </a>
                        </div>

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
                              <div className="flex items-center gap-1 text-[9px] text-slate-500 mt-1 font-medium truncate">
                                <span className="truncate">
                                  or {kokoEnabled ? bnpl.kokoCount : bnpl.payzyCount}× <b className="text-slate-800 font-mono font-bold">Rs. {(kokoEnabled ? bnpl.kokoAmount : bnpl.payzyAmount).toLocaleString('en-US')}</b>
                                </span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  {kokoEnabled && (
                                    <a href="https://paykoko.com/" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Pay with Koko">
                                      <img src="/images/payments/koko-logo.png" alt="Koko" className="h-2.5 object-contain" />
                                    </a>
                                  )}
                                  {kokoEnabled && payzyEnabled && (
                                    <span className="text-slate-300 text-[9px]">/</span>
                                  )}
                                  {payzyEnabled && (
                                    <a href="https://payzy.lk/" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Pay with PayZy">
                                      <img src="/images/payments/payzy-logo.png" alt="PayZy" className="h-2 object-contain" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="w-8 h-8 rounded-xl bg-[#e31b23] hover:bg-red-700 text-white flex items-center justify-center transition-all duration-300 group-hover:scale-105 shrink-0 shadow-xs">
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Skeletons rendered during batch loading */}
                {isLoadingBatch && (
                  <>
                    <div className="w-full sm:w-[calc(50%-10px)] md:w-[calc(33.333%-13.33px)] lg:w-[calc(20%-16px)] max-w-[320px] lg:max-w-none shrink-0"><ProductCardSkeleton /></div>
                    <div className="w-full sm:w-[calc(50%-10px)] md:w-[calc(33.333%-13.33px)] lg:w-[calc(20%-16px)] max-w-[320px] lg:max-w-none shrink-0"><ProductCardSkeleton /></div>
                    <div className="w-full sm:w-[calc(50%-10px)] md:w-[calc(33.333%-13.33px)] lg:w-[calc(20%-16px)] max-w-[320px] lg:max-w-none shrink-0"><ProductCardSkeleton /></div>
                    <div className="w-full sm:w-[calc(50%-10px)] md:w-[calc(33.333%-13.33px)] lg:w-[calc(20%-16px)] max-w-[320px] lg:max-w-none shrink-0"><ProductCardSkeleton /></div>
                    <div className="w-full sm:w-[calc(50%-10px)] md:w-[calc(33.333%-13.33px)] lg:w-[calc(20%-16px)] max-w-[320px] lg:max-w-none shrink-0"><ProductCardSkeleton /></div>
                  </>
                )}
                    </div>

              {/* Infinite Scroll Trigger Sentinel */ }
                  <div ref={sentinelRef} className="h-6 w-full pointer-events-none" />

                  {/* Progressive Progress & Manual Load Control Bar / Completion Stage */ }
                  {
                    hasMore ? (
                      <div className="p-6 sm:p-8 rounded-xl bg-white shadow-[0_10px_30px_-5px_rgba(0,0,0,0.06),0_2px_8px_-2px_rgba(0,0,0,0.04)] border-0 flex flex-col md:flex-row items-center justify-between gap-6">
                        <div className="space-y-2.5 w-full md:flex-1 text-left">
                          <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                            <span className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-brand-500 animate-pulse" />
                              Loaded {visibleProducts.length} of {filteredProducts.length} products
                            </span>
                            <span className="text-[11px] font-mono font-black text-brand-600 bg-brand-50 px-2.5 py-0.5 rounded-lg">
                              {Math.round((visibleProducts.length / filteredProducts.length) * 100)}% EXPLORED
                            </span>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-brand-600 via-brand-500 to-red-500 rounded-full transition-all duration-500 shadow-glow-sm"
                              style={{ width: `${(visibleProducts.length / filteredProducts.length) * 100}%` }}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleManualLoadMore}
                          disabled={isLoadingBatch}
                          className="w-full md:w-auto shrink-0 inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm transition-all shadow-soft hover:scale-105 active:scale-95 disabled:opacity-60 cursor-pointer"
                        >
                          {isLoadingBatch ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin text-brand-400" />
                              <span>Loading Next Batch...</span>
                            </>
                          ) : (
                            <>
                              <PackagePlus className="w-4 h-4 text-brand-400" />
                              <span>Show more products ({filteredProducts.length - visibleProducts.length} Remaining)</span>
                              <ArrowRight className="w-4 h-4" />
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <div 
                        className="p-8 sm:p-10 rounded-2xl text-center space-y-4 shadow-[0_16px_36px_rgba(237,28,36,0.22)] relative overflow-hidden"
                        style={{ background: 'linear-gradient(135deg, #ED1C24 0%, #C9141B 50%, #900D12 100%)' }}
                      >
                        <div className="w-12 h-12 rounded-2xl bg-white/20 text-white flex items-center justify-center mx-auto shadow-sm backdrop-blur-sm">
                          <ShieldCheck className="w-6 h-6" />
                        </div>

                        <div className="space-y-1.5 max-w-md mx-auto">
                          <h4 className="text-base sm:text-lg font-black text-white font-display tracking-tight">
                            You've Viewed All {filteredProducts.length} Matching products
                          </h4>
                          <p className="text-xs sm:text-sm text-white/85">
                            Need a custom accessory bundle or bulk inquiry? Our Walasmulla team is ready on WhatsApp.
                          </p>
                        </div>

                        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                          <a
                            href="https://wa.me/94712500420?text=Hi%20Tyrelink,%20I%20am%20looking%20for%20a%20custom%20setup%20recommendation"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-white hover:bg-slate-100 text-brand-600 font-bold text-xs shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
                          >
                            <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                              <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                            </svg>
                            <span>Request Custom Setup on WhatsApp</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                            className="inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl bg-white/20 hover:bg-white/30 text-white font-bold text-xs border border-white/30 backdrop-blur-sm transition-all cursor-pointer"
                          >
                            <span>Back to Top</span>
                            <ArrowRight className="w-3.5 h-3.5 -rotate-90" />
                          </button>
                        </div>
                      </div>
                    )
                  }
            </div>
              ) : (
            <div className="catalog-empty">
              <span className="catalog-empty-icon">
                {catalogIsEmpty || categoryIsEmpty ? <Boxes size={28} aria-hidden="true" /> : <Search size={28} aria-hidden="true" />}
              </span>
              <h3>{catalogIsEmpty ? 'No products listed yet' : categoryIsEmpty ? 'Nothing listed in this category yet' : 'No products match your filters'}</h3>
              <p>
                {catalogIsEmpty
                  ? 'Looking for a tyre size or a specific tool? Ask us what’s available.'
                  : categoryIsEmpty
                    ? 'Browse the rest of the catalog or ask our team about this category.'
                    : 'Remove a filter or try another tyre size, brand, or product name.'}
              </p>
              <div className="catalog-empty-actions">
                {filtersCount > 0 && !catalogIsEmpty && (
                  <button className="catalog-primary-action" type="button" onClick={clearAllFilters}>Clear filters</button>
                )}
                {categoryIsEmpty && <a className="catalog-primary-action" href="/shop/">Browse all products</a>}
                <a className={catalogIsEmpty ? 'catalog-primary-action' : 'catalog-secondary-action'} href="/contact/">
                  <MessageCircle size={17} aria-hidden="true" /> Ask about availability
                </a>
                {catalogIsEmpty && <a className="catalog-secondary-action" href="/tools/">Find my tyre size</a>}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
