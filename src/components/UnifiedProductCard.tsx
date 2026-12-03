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

  const specPills = Object.entries(product.specs || {})
    .filter(([k, v]) => v && !/^(tyre size|size|rim size|vehicle)$/i.test(k))
    .slice(0, 2);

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
        className={`product-image-stage relative w-[104px] sm:w-[116px] rounded-xl overflow-hidden border border-slate-100 flex items-center justify-center p-2 bg-[#f5f5f1] shrink-0 ${expandOnHover ? 'catalog-hover-stage' : ''}`}
      >
        <img
          src={product.featuredImage}
          alt={product.title}
          loading="lazy"
          className="w-full h-full max-h-[108px] object-contain group-hover:scale-106 transition-transform duration-500 ease-out"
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
          <div className="flex items-center gap-1.5 mb-1.5 flex-nowrap pr-12">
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

          {expandOnHover && (
            <div className="catalog-hover-specs">
              {specPills.map(([key, val]) => (
                <span key={key} className="catalog-hover-spec-pill">
                  {val}
                </span>
              ))}
              <span className="catalog-hover-spec-pill catalog-hover-spec-cod">Islandwide COD</span>
            </div>
          )}
        </div>

        <div className="pt-2 mt-2 border-t border-slate-100 flex items-end justify-between gap-2">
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

          <button
            type="button"
            onClick={handleAddToCart}
            aria-label={`Add ${product.title} to cart`}
            title={added ? 'Added to cart' : 'Add to cart'}
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-xs ${added
                ? 'bg-emerald-600 text-white'
                : 'bg-[#e31b23] hover:bg-red-700 text-white active:scale-95 hover:scale-105'
              }`}
          >
            {added ? <Check className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
