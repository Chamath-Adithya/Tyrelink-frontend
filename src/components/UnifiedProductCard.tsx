import React, { useState } from 'react';
import { Check, Edit3, ShoppingBag } from 'lucide-react';
import { addToCart } from '../utils/cartStore';
import { findBrandMeta, findCategoryMeta } from '../utils/taxonomyHelpers';
import type { BrandInfo, CategoryInfo, Product } from '../types';

interface UnifiedProductCardProps {
  product: Product;
  brandsList: BrandInfo[];
  categoriesList: CategoryInfo[];
  kokoEnabled: boolean;
  payzyEnabled: boolean;
  kokoCount?: number;
  kokoAmount?: number;
  payzyCount?: number;
  payzyAmount?: number;
  extraClassName?: string;
  style?: React.CSSProperties;
  expandOnHover?: boolean;
}

export default function UnifiedProductCard({
  product,
  brandsList,
  categoriesList,
  kokoEnabled,
  payzyEnabled,
  kokoCount: kokoCountProp,
  kokoAmount: kokoAmountProp,
  payzyCount: payzyCountProp,
  payzyAmount: payzyAmountProp,
  extraClassName = '',
  style,
  expandOnHover = false,
}: UnifiedProductCardProps) {
  const [added, setAdded] = useState(false);

  const kokoCount = kokoCountProp ?? product.kokoInstallmentCount ?? product.installmentCount ?? 3;
  const kokoMonthly =
    kokoAmountProp ??
    product.kokoInstallmentAmount ??
    product.installmentAmount ??
    Math.round(product.price / kokoCount);
  const payzyCount = payzyCountProp ?? product.payzyInstallmentCount ?? 4;
  const payzyMonthly =
    payzyAmountProp ?? product.payzyInstallmentAmount ?? Math.round(product.price / payzyCount);

  const savings = product.originalPrice ? product.originalPrice - product.price : null;
  const tyreSize =
    product.specs?.['Tyre Size'] ||
    product.specs?.['Size'] ||
    product.specs?.['Rim Size'] ||
    '';
  const vehicleFit = product.specs?.['Vehicle'] || '';

  const brandMeta = findBrandMeta(brandsList, product.brand);
  const catMeta = findCategoryMeta(categoriesList, product.category);
  const catLabel = catMeta?.name || product.category.replace(/-/g, ' ');
  const isOutOfStock = product.stockCount === 0;
  const isPriceOnRequest = Boolean(product.priceOnRequest) || !product.price || Number(product.price) <= 0;
  const whatsappInquiryUrl = `https://wa.me/94712500420?text=${encodeURIComponent(`Hi TyreLink, please share the price and availability for ${product.title}`)}`;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    addToCart({
      id: product.id,
      slug: product.slug,
      title: product.title,
      price: product.price,
      image: product.featuredImage,
      brand: product.brand,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <div
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest('a, button')) return;
        window.location.href = `/product/${product.slug}`;
      }}
      style={style}
      className={`product-card tyrelink-product-card bg-white w-full flex flex-row items-stretch p-3 gap-3 group relative text-left rounded-2xl border border-slate-200 hover:border-[#e31b23]/70 transition-all duration-300 hover:-translate-y-1 overflow-hidden cursor-pointer select-none shadow-sm hover:shadow-xl ${expandOnHover ? 'catalog-hover-card' : ''} ${extraClassName}`}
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
        className={`product-image-stage relative w-[126px] sm:w-[132px] rounded-xl overflow-hidden border border-slate-100 flex items-center justify-center p-1.5 bg-[#f5f5f1] shrink-0 ${expandOnHover ? 'catalog-hover-stage' : ''}`}
      >
        <img
          src={product.featuredImage}
          alt={product.title}
          loading="lazy"
          className="w-full h-full max-h-[120px] object-contain mix-blend-multiply group-hover:scale-106 transition-transform duration-500 ease-out"
        />

        <div className="absolute top-1.5 left-1.5 flex flex-col gap-1 z-10 pointer-events-none">
          {product.isFlashDeal && product.flashDealDiscount && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-[#e31b23] text-white shadow-sm">
              -{product.flashDealDiscount}%
            </span>
          )}
          {savings && savings > 0 && !product.isFlashDeal && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-sm">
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

      {/* Right Side: Details, Meta, Price & Cart Action */}
      <div className={`flex-1 flex flex-col justify-between min-w-0 ${expandOnHover ? 'catalog-hover-body' : ''}`}>
        <div>
          <div className="catalog-tax-row flex items-center gap-1.5 mb-1.5 flex-nowrap pr-12">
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
            <h3 className="text-[13.5px] sm:text-sm font-extrabold text-slate-900 line-clamp-2 group-hover:text-brand-600 transition-colors leading-snug font-sans">
              {product.title}
            </h3>
          </a>

          <div className="flex items-center gap-1.5 mt-1 text-[10.5px] text-slate-500 font-medium truncate">
            <span
              className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${isOutOfStock ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
            />
            <span className="truncate">
              {isOutOfStock ? 'On Request' : 'In Stock'} · {vehicleFit || catLabel}
            </span>
          </div>
        </div>

        <div className="pt-2 mt-2 border-t border-slate-100 flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              {isPriceOnRequest ? (
                <span className="text-xs sm:text-[13px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                  Ask for Price
                </span>
              ) : (
                <>
                  <span className="text-[15px] sm:text-base font-black text-[#e31b23] font-display tracking-tight leading-none whitespace-nowrap">
                    Rs. {product.price.toLocaleString('en-US')}
                  </span>
                  {product.originalPrice && (
                    <span className="text-[10px] text-slate-400 line-through font-mono shrink-0">
                      Rs. {product.originalPrice.toLocaleString('en-US')}
                    </span>
                  )}
                </>
              )}
            </div>

            {!isPriceOnRequest && (kokoEnabled || payzyEnabled) && (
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
                  {kokoEnabled && payzyEnabled && <span className="text-slate-300 text-[9px]">/</span>}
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

          {isPriceOnRequest ? (
            <a
              href={whatsappInquiryUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              aria-label={`Ask price on WhatsApp for ${product.title}`}
              title="Ask price on WhatsApp"
              className="w-10 h-10 sm:w-8 sm:h-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-xs active:scale-95 hover:scale-105"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12.04 2C6.51 2 2.02 6.49 2.02 12.02c0 1.77.46 3.5 1.34 5.02L2 22l5.09-1.33a9.98 9.98 0 0 0 4.95 1.31h.01c5.53 0 10.02-4.49 10.02-10.02C22.07 6.49 17.57 2 12.04 2Zm5.82 14.21c-.25.7-1.45 1.34-2 1.42-.51.08-1.16.11-1.87-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.38.79-.38.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.84 2.06.91 2.21.08.15.13.33.02.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.16 1.37 2.46 1.52.3.15.48.13.66-.08.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.13.08.73-.17 1.43Z" />
              </svg>
            </a>
          ) : (
            <button
              type="button"
              onClick={handleAddToCart}
              aria-label={`Add ${product.title} to cart`}
              title={added ? 'Added to cart' : 'Add to cart'}
              className={`w-10 h-10 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-xs ${added
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#e31b23] hover:bg-red-700 text-white active:scale-95 hover:scale-105'
                }`}
            >
              {added ? <Check className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
