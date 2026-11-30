import React, { useState, useEffect } from 'react';
import type { PaymentMethodInfo, Product } from '../types';
import {
  getLiveProducts,
  ADMIN_EVENT_PRODUCTS,
  getLivePaymentMethods,
  subscribePaymentMethods,
  syncPaymentMethodsFromApi,
} from '../utils/adminStore';

interface ProductKokoBannerProps {
  product: Product;
}

export default function ProductKokoBanner({ product: initialProduct }: ProductKokoBannerProps) {
  const [product, setProduct] = useState<Product>(initialProduct);
  const [methods, setMethods] = useState<PaymentMethodInfo[]>(() => getLivePaymentMethods());

  useEffect(() => {
    setMethods(getLivePaymentMethods());
    syncPaymentMethodsFromApi().then(setMethods).catch(() => {});
    const unsubP = subscribePaymentMethods(setMethods);

    const syncProduct = () => {
      if (typeof window !== 'undefined') {
        const liveList = getLiveProducts();
        const current = liveList.find((p) => p.id === initialProduct.id || p.slug === initialProduct.slug);
        if (current) setProduct(current);
      }
    };

    syncProduct();

    const handleUpdate = (e: any) => {
      if (Array.isArray(e.detail)) {
        const current = e.detail.find((p: any) => p.id === initialProduct.id || p.slug === initialProduct.slug);
        if (current) setProduct(current);
      }
    };

    window.addEventListener(ADMIN_EVENT_PRODUCTS, handleUpdate);
    return () => {
      unsubP();
      window.removeEventListener(ADMIN_EVENT_PRODUCTS, handleUpdate);
    };
  }, [initialProduct.id, initialProduct.slug]);

  const bnplMethods = methods.filter((m) => m.enabled && m.isInstallment);
  if (bnplMethods.length === 0) return null;

  return (
    <div className="w-full p-4 sm:p-4.5 rounded-2xl bg-gradient-to-r from-red-50/60 via-white to-sky-50/60 backdrop-blur-md border border-slate-200/90 shadow-2xs space-y-3">
      {bnplMethods.map((m, idx) => {
        const isKoko = m.id.toLowerCase() === 'koko';
        const isPayzy = m.id.toLowerCase() === 'payzy';
        const count = isKoko
          ? product.kokoInstallmentCount || product.installmentCount || m.installmentCount || 3
          : isPayzy
          ? product.payzyInstallmentCount || m.installmentCount || 4
          : m.installmentCount || 3;
        const amount = isKoko
          ? product.kokoInstallmentAmount || product.installmentAmount || Math.round(product.price / count)
          : isPayzy
          ? product.payzyInstallmentAmount || Math.round(product.price / count)
          : Math.round(product.price / count);

        return (
          <React.Fragment key={m.id}>
            {idx > 0 && <div className="h-px bg-slate-200/80 w-full" />}
            <div className="flex items-center justify-between text-xs sm:text-[13px] text-slate-700 font-medium flex-wrap gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span>{isPayzy ? `or up to ${count} X` : `or ${count} X`}</span>
                <span className="font-mono font-black text-slate-900 text-sm">
                  Rs.{amount.toLocaleString('en-US')}
                </span>
                <span className="text-slate-500">with</span>
                {m.image ? (
                  m.url ? (
                    <a
                      href={m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 cursor-pointer hover:opacity-85 transition-opacity"
                      title={m.name}
                    >
                      <img
                        src={m.image}
                        alt={m.name}
                        className="h-4 sm:h-5 max-h-[20px] w-auto object-contain inline-block"
                        style={{ height: '18px', maxWidth: '70px', objectFit: 'contain' }}
                      />
                    </a>
                  ) : (
                    <img
                      src={m.image}
                      alt={m.name}
                      className="h-4 sm:h-5 max-h-[20px] w-auto object-contain inline-block"
                      style={{ height: '18px', maxWidth: '70px', objectFit: 'contain' }}
                    />
                  )
                ) : (
                  <strong className="text-slate-900">{m.name}</strong>
                )}
              </div>
              {m.badgeText && (
                <span className="text-[10px] text-brand-600 font-bold uppercase tracking-wider bg-red-100/70 px-2 py-0.5 rounded-full border border-red-200/50">
                  {m.badgeText}
                </span>
              )}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}
