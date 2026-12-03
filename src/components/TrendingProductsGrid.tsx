import React, { useEffect, useState } from 'react';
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
import UnifiedProductCard from './UnifiedProductCard';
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
      {featured.map((product) => (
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
  );
}
