import React, { useEffect, useState } from 'react';
import { ArrowRight, Edit3 } from 'lucide-react';
import {
  ADMIN_EVENT_CAMPAIGNS,
  ADMIN_EVENT_PRODUCTS,
  getLiveBrands,
  getLiveCategories,
  getLivePaymentMethods,
  isPaymentMethodEnabled,
  subscribeBrands,
  subscribeCategories,
  subscribePaymentMethods,
  syncPaymentMethodsFromApi,
} from '../utils/adminStore';
import { fetchProducts } from '../services/productService';
import { findBrandMeta, findCategoryMeta } from '../utils/taxonomyHelpers';
import type { BrandInfo, CategoryInfo, PaymentMethodInfo, Product } from '../types';

export default function TrendingProductsGrid() {
  const [featured, setFeatured] = useState<Product[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodInfo[]>([]);
  const [brandsList, setBrandsList] = useState<BrandInfo[]>([]);
  const [categoriesList, setCategoriesList] = useState<CategoryInfo[]>([]);

  useEffect(() => {
    setPaymentMethods(getLivePaymentMethods());
    setBrandsList(getLiveBrands());
    setCategoriesList(getLiveCategories());
    syncPaymentMethodsFromApi();

    const unsubPay = subscribePaymentMethods(() => setPaymentMethods(getLivePaymentMethods()));
    const unsubBrands = subscribeBrands(() => setBrandsList(getLiveBrands()));
    const unsubCats = subscribeCategories(() => setCategoriesList(getLiveCategories()));

    let active = true;
    async function load() {
      try {
        const { products: list } = await fetchProducts();
        if (!active || !Array.isArray(list)) return;
        const picked = list
          .filter(
            (p) =>
              p?.isBestSeller ||
              (p as any)?.is_best_seller ||
              p?.isFeatured ||
              (p as any)?.is_featured
          )
          .slice(0, 4);
        setFeatured(picked);

        const trendingEl = document.getElementById('trending-stacking-section');
        if (trendingEl) {
          trendingEl.style.display = list.length === 0 || picked.length === 0 ? 'none' : '';
        }
      } catch {
        // Ignore transient network errors
      }
    }

    load();
    window.addEventListener(ADMIN_EVENT_PRODUCTS, load);
    window.addEventListener(ADMIN_EVENT_CAMPAIGNS, load);
    window.addEventListener('astro:page-load', load);

    return () => {
      active = false;
      unsubPay();
      unsubBrands();
      unsubCats();
      window.removeEventListener(ADMIN_EVENT_PRODUCTS, load);
      window.removeEventListener(ADMIN_EVENT_CAMPAIGNS, load);
      window.removeEventListener('astro:page-load', load);
    };
  }, []);

  const kokoEnabled = isPaymentMethodEnabled(paymentMethods, 'koko');
  const payzyEnabled = isPaymentMethodEnabled(paymentMethods, 'payzy');

  return (
    <div
      id="trending-products-grid"
      className="max-w-[1520px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 stagger-children"
    >
      {featured.map((product) => {
        const kokoCount = product.kokoInstallmentCount || product.installmentCount || 3;
        const kokoMonthly =
          product.kokoInstallmentAmount ||
          product.installmentAmount ||
          Math.round(product.price / kokoCount);
        const payzyCount = product.payzyInstallmentCount || 4;
        const payzyMonthly = product.payzyInstallmentAmount || Math.round(product.price / payzyCount);
        const savings = product.originalPrice ? product.originalPrice - product.price : null;
        const tyreSize =
          product.specs?.['Tyre Size'] ||
          product.specs?.['Size'] ||
          product.specs?.['Rim Size'] ||
          '';
        const brandMeta = findBrandMeta(brandsList, product.brand);
        const catMeta = findCategoryMeta(categoriesList, product.category);
        const catLabel = catMeta?.name || product.category.replace(/-/g, ' ');

        return (
          <div
            key={product.id}
            onClick={(e) => {
              const target = e.target as HTMLElement;
              if (target.closest('a, button')) return;
              window.location.href = `/product/${product.slug}`;
            }}
            className="product-card tyrelink-product-card bg-white w-full min-h-[168px] flex flex-row items-stretch p-3 sm:p-3.5 gap-3 sm:gap-4 group relative text-left rounded-2xl border border-slate-200 hover:border-[#e31b23]/70 transition-all duration-300 hover:-translate-y-1 overflow-hidden cursor-pointer select-none shadow-sm hover:shadow-xl"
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
              className="product-image-stage relative w-[104px] sm:w-[122px] rounded-xl overflow-hidden border border-slate-100 flex items-center justify-center p-2.5 bg-[#f5f5f1] shrink-0"
            >
              <img
                src={product.featuredImage}
                alt={product.title}
                loading="lazy"
                className="w-full h-full max-h-[120px] object-contain group-hover:scale-106 transition-transform duration-500 ease-out"
              />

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
                <div className="flex items-center gap-1.5 mb-2 flex-nowrap pr-12">
                  <span className="taxonomy-product-mark taxonomy-product-logo" title={product.brand}>
                    {brandMeta?.image ? (
                      <img src={brandMeta.image} alt={product.brand} loading="lazy" />
                    ) : (
                      <span className="text-[10px] font-extrabold text-slate-800 uppercase tracking-wide truncate">
                        {product.brand}
                      </span>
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

                <a href={`/product/${product.slug}`} className="block">
                  <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 line-clamp-2 group-hover:text-brand-600 transition-colors leading-snug font-sans">
                    {product.title}
                  </h3>
                </a>
              </div>

              <div className="pt-2.5 mt-2 border-t border-slate-100 flex items-end justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className="text-[15px] sm:text-base font-black text-[#e31b23] font-display tracking-tight leading-none whitespace-nowrap">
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
                        or {kokoEnabled ? kokoCount : payzyCount}×{' '}
                        <b className="text-slate-800 font-mono font-bold">
                          Rs. {(kokoEnabled ? kokoMonthly : payzyMonthly).toLocaleString('en-US')}
                        </b>
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {kokoEnabled && (
                          <a
                            href="https://paykoko.com/"
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title="Pay with Koko"
                          >
                            <img src="/images/payments/koko-logo.png" alt="Koko" className="h-2.5 object-contain" />
                          </a>
                        )}
                        {kokoEnabled && payzyEnabled && (
                          <span className="text-slate-300 text-[9px]">/</span>
                        )}
                        {payzyEnabled && (
                          <a
                            href="https://payzy.lk/"
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title="Pay with PayZy"
                          >
                            <img src="/images/payments/payzy-logo.png" alt="PayZy" className="h-2 object-contain" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <a
                  href={`/product/${product.slug}`}
                  className="w-8 h-8 rounded-xl bg-[#e31b23] hover:bg-red-700 text-white flex items-center justify-center transition-all duration-300 group-hover:scale-105 shrink-0 shadow-xs"
                  aria-label={`View ${product.title}`}
                >
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </a>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
