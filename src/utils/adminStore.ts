import type { BrandInfo, CampaignsData, CategoryInfo, FlashSaleConfig, HomeSectionsConfig, PaymentMethodInfo, Product, StorePricingConfig } from '../types';
import defaultCampaigns from '../data/campaigns.json';
import defaultProducts from '@catalog/products';
import defaultBrands from '@catalog/brands';
import defaultCategories from '@catalog/categories';
import brandArtwork from '../data/brands.json';
import categoryArtwork from '../data/categories.json';
import previousImages from '../data/legacy-taxonomy-images.json';
import { resolveTaxonomyImages } from './taxonomyImages.mjs';
import defaultPaymentMethods from '../data/paymentMethods.json';
import defaultHomeSections from '../data/homeSections.json';
import { request } from '../services/apiClient';
import { createAdminProduct, updateAdminProduct, deleteAdminProduct, saveCampaignsToApi, invalidateProductCache } from '../services/productService';

import { getAdminSession, saveAdminSession } from '../services/authService';
export { ADMIN_EVENT_AUTH, clearAdminSession, getAdminSession, saveAdminSession, subscribeAdmin } from '../services/authService';
const CAMPAIGNS_KEY = 'tyrelink_campaigns_override_v2';
const PRODUCTS_KEY = 'tyrelink_products_override_v2';
const BRANDS_KEY = 'tyrelink_brands_override_v1';
const CATEGORIES_KEY = 'tyrelink_categories_override_v1';
const PAYMENT_METHODS_KEY = 'tyrelink_payment_methods_override_v1';
const PRICING_CONFIG_KEY = 'tyrelink_pricing_config_v1';
const HOME_SECTIONS_KEY = 'tyrelink_home_sections_override_v1';

// Custom Event Names
export const ADMIN_EVENT_CAMPAIGNS = 'tyrelink:campaigns-updated';
export const ADMIN_EVENT_PRODUCTS = 'tyrelink:products-updated';
export const ADMIN_EVENT_BRANDS = 'tyrelink:brands-updated';
export const ADMIN_EVENT_CATEGORIES = 'tyrelink:categories-updated';
export const ADMIN_EVENT_PAYMENTS = 'tyrelink:payment-methods-updated';
export const ADMIN_EVENT_PRICING = 'tyrelink:pricing-config-updated';
export const ADMIN_EVENT_HOME_SECTIONS = 'tyrelink:home-sections-updated';

export function isEditModeActive(): boolean {
  const session = getAdminSession();
  return Boolean(session && session.editMode);
}

export function toggleEditMode(forceState?: boolean): boolean {
  const session = getAdminSession();
  if (!session) return false;

  session.editMode = typeof forceState === 'boolean' ? forceState : !session.editMode;
  saveAdminSession(session);
  return session.editMode;
}

export function getCampaignsData(): CampaignsData {
  if (typeof window === 'undefined') return defaultCampaigns as CampaignsData;
  try {
    const local = localStorage.getItem(CAMPAIGNS_KEY);
    if (local) {
      return JSON.parse(local);
    }
  } catch (e) {
    console.warn('Failed reading campaigns cache', e);
  }
  return defaultCampaigns as CampaignsData;
}

export function isFlashSaleLive(config?: FlashSaleConfig): boolean {
  const cfg = config || getCampaignsData().flashSale;
  if (!cfg || !cfg.isActive) return false;

  const now = Date.now();
  const start = new Date(cfg.startTime).getTime();
  const end = new Date(cfg.endTime).getTime();

  return now >= start && now <= end;
}

/**
 * Save Campaigns Data to Go API Backend + localStorage cache
 */
export async function saveCampaignsData(data: CampaignsData): Promise<{ success: boolean; error?: string }> {
  const result = await saveCampaignsToApi(data);
  if (!result.success) return result;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(data));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_CAMPAIGNS, { detail: data }));
    } catch (e) {
      console.warn('Local campaign storage error', e);
    }
  }
  return { success: true };
}

export function getLiveProducts(): Product[] {
  if (typeof window === 'undefined') return defaultProducts as unknown as Product[];
  try {
    const local = localStorage.getItem(PRODUCTS_KEY);
    if (local) {
      return JSON.parse(local);
    }
  } catch (e) {
    console.warn('Failed reading products cache', e);
  }
  return defaultProducts as unknown as Product[];
}

export function setLocalProductsCache(products: Product[]): void {
  if (typeof window === 'undefined') return;
  invalidateProductCache();
  try {
    localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products));
    window.dispatchEvent(new CustomEvent(ADMIN_EVENT_PRODUCTS, { detail: products }));
  } catch (e) {
    console.warn('Local products storage error', e);
  }
}

/**
 * Persist a single created or updated product to Go API Backend + local cache
 */
export async function saveSingleProduct(
  product: Product,
  isNew: boolean
): Promise<{ success: boolean; product?: Product; error?: string }> {
  const stampedProduct: Product = {
    ...product,
    updatedAt: new Date().toISOString(),
  };
  const cleanPrice = Math.max(0, Number(stampedProduct.price) || 0);
  const cleanOrigPrice = stampedProduct.originalPrice && Number(stampedProduct.originalPrice) > cleanPrice
    ? Number(stampedProduct.originalPrice)
    : 0;
  const payload = {
    ...stampedProduct,
    price: cleanPrice,
    priceMinor: Math.round(cleanPrice * 100),
    originalPrice: cleanOrigPrice || undefined,
    originalPriceMinor: cleanOrigPrice ? Math.round(cleanOrigPrice * 100) : 0,
    size: stampedProduct.specs?.['Size'] || (stampedProduct as any).size || '',
  };

  const apiRes = isNew
    ? await createAdminProduct(payload)
    : await updateAdminProduct(stampedProduct.id, payload);

  if (!apiRes.success) return { success: false, error: apiRes.error || 'Product could not be saved.' };
  const savedProduct = apiRes.product || product;
  const allProducts = getLiveProducts();
  const updatedList = isNew
    ? [savedProduct, ...allProducts.filter((p) => p.id !== savedProduct.id)]
    : allProducts.map((p) => (p.id === savedProduct.id ? savedProduct : p));
  setLocalProductsCache(updatedList);

  return { success: true, product: savedProduct };
}

/**
 * Legacy multi-product updater (used by batch tools); updates only changed items or persists bulk stock/flags
 */
export async function saveLiveProducts(products: Product[]): Promise<{ success: boolean; error?: string }> {
  setLocalProductsCache(products);
  try {
    for (const p of products) {
      await request(`/v1/admin/products/${encodeURIComponent(p.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ ...p, name: p.title }),
      });
    }
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Saved in this browser only. Sign in and connect the API to publish.',
    };
  }
  return { success: true };
}

/**
 * Toggle single product stock availability cleanly without touching all other products
 */
export async function toggleProductStock(productId: string, inStock: boolean): Promise<{ success: boolean; error?: string }> {
  const allProducts = getLiveProducts();
  const target = allProducts.find((p) => p.id === productId || p.slug === productId);
  if (!target) return { success: false, error: 'Product not found' };

  const updatedProduct: Product = {
    ...target,
    inStock,
    stockCount: inStock ? Math.max(1, target.stockCount || 5) : 0,
  };
  return saveSingleProduct(updatedProduct, false);
}

/**
 * Delete a product from local cache, campaigns, and Go Backend API
 */
export async function deleteLiveProduct(productId: string, permanent = false): Promise<{ success: boolean; error?: string }> {
  const result = await deleteAdminProduct(productId, permanent);
  if (!result.success) return result;
  const allProducts = getLiveProducts();
  const updated = allProducts.filter((p) => p.id !== productId && p.slug !== productId);
  setLocalProductsCache(updated);

  if (typeof window !== 'undefined') {
    const campaigns = getCampaignsData();
    let campaignsChanged = false;
    if (campaigns.flashSale?.productIds?.includes(productId)) {
      campaigns.flashSale.productIds = campaigns.flashSale.productIds.filter((id) => id !== productId);
      campaignsChanged = true;
    }
    if (campaigns.trending?.productIds?.includes(productId)) {
      campaigns.trending.productIds = campaigns.trending.productIds.filter((id) => id !== productId);
      campaignsChanged = true;
    }
    if (campaignsChanged) {
      await saveCampaignsData(campaigns);
    }
  }

  return { success: true };
}

export function resetStoreData(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(CAMPAIGNS_KEY);
  localStorage.removeItem(PRODUCTS_KEY);
  window.dispatchEvent(new CustomEvent(ADMIN_EVENT_CAMPAIGNS, { detail: defaultCampaigns }));
  window.dispatchEvent(new CustomEvent(ADMIN_EVENT_PRODUCTS, { detail: defaultProducts }));
}

export function exportDatabaseBackup(): void {
  if (typeof window === 'undefined') return;

  const backupData = {
    exportDate: new Date().toISOString(),
    version: '2.0.0',
    system: 'Tyrelink Automotive Store',
    campaigns: getCampaignsData(),
    products: getLiveProducts(),
  };

  const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tyrelink-backup-${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function importDatabaseBackup(file: File): Promise<{ success: boolean; error?: string }> {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);

    if (!parsed.products || !Array.isArray(parsed.products)) {
      return { success: false, error: 'Invalid backup file format: missing products array.' };
    }

    setLocalProductsCache(parsed.products);

    if (parsed.campaigns && parsed.campaigns.flashSale) {
      await saveCampaignsData(parsed.campaigns);
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed parsing JSON file' };
  }
}

export function extractYouTubeId(urlOrId: string): string {
  if (!urlOrId) return '';
  const trimmed = urlOrId.trim();
  if (trimmed.length === 11 && !trimmed.includes('/') && !trimmed.includes('.')) {
    return trimmed;
  }
  const match = trimmed.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
  return match ? match[1] : trimmed;
}

function readLocalList<T>(key: string, fallback: T[]): T[] {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return fallback;
}

export function getLiveBrands(): BrandInfo[] {
  return resolveTaxonomyImages(readLocalList<BrandInfo>(BRANDS_KEY, defaultBrands), brandArtwork, previousImages.brands);
}

export function getLiveCategories(): CategoryInfo[] {
  return resolveTaxonomyImages(readLocalList<CategoryInfo>(CATEGORIES_KEY, defaultCategories), categoryArtwork, previousImages.categories);
}

export async function syncBrandsFromApi(): Promise<BrandInfo[]> {
  try {
    const res = await request<{ data?: BrandInfo[] }>('/v1/brands', { method: 'GET' });
    if (Array.isArray(res?.data) && res.data.length > 0) {
      const normalized = resolveTaxonomyImages(res.data, brandArtwork, previousImages.brands);
      localStorage.setItem(BRANDS_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_BRANDS, { detail: normalized }));
      return normalized;
    }
  } catch {}
  return getLiveBrands();
}

export async function syncCategoriesFromApi(): Promise<CategoryInfo[]> {
  try {
    const res = await request<{ data?: CategoryInfo[] }>('/v1/categories', { method: 'GET' });
    if (Array.isArray(res?.data) && res.data.length > 0) {
      const normalized = resolveTaxonomyImages(res.data, categoryArtwork, previousImages.categories);
      localStorage.setItem(CATEGORIES_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_CATEGORIES, { detail: normalized }));
      return normalized;
    }
  } catch {}
  return getLiveCategories();
}

export async function saveLiveBrands(brands: BrandInfo[]): Promise<{ success: boolean; error?: string }> {
  try {
    await request('/v1/admin/brands', { method: 'PUT', body: JSON.stringify({ data: brands }) });
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed saving brands' };
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(BRANDS_KEY, JSON.stringify(brands));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_BRANDS, { detail: brands }));
    } catch {}
  }
  return { success: true };
}

export async function saveLiveCategories(categories: CategoryInfo[]): Promise<{ success: boolean; error?: string }> {
  try {
    await request('/v1/admin/categories', { method: 'PUT', body: JSON.stringify({ data: categories }) });
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed saving categories' };
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_CATEGORIES, { detail: categories }));
    } catch {}
  }
  return { success: true };
}

export function subscribeBrands(callback: (brands: BrandInfo[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => callback((e as CustomEvent<BrandInfo[]>).detail);
  window.addEventListener(ADMIN_EVENT_BRANDS, handler);
  return () => window.removeEventListener(ADMIN_EVENT_BRANDS, handler);
}

export function subscribeCategories(callback: (categories: CategoryInfo[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => callback((e as CustomEvent<CategoryInfo[]>).detail);
  window.addEventListener(ADMIN_EVENT_CATEGORIES, handler);
  return () => window.removeEventListener(ADMIN_EVENT_CATEGORIES, handler);
}

export function getLivePaymentMethods(): PaymentMethodInfo[] {
  return readLocalList<PaymentMethodInfo>(PAYMENT_METHODS_KEY, defaultPaymentMethods as PaymentMethodInfo[]);
}

export function isPaymentMethodEnabled(methods: PaymentMethodInfo[], id: string): boolean {
  const found = methods.find((m) => m.id.toLowerCase() === id.toLowerCase());
  return Boolean(found && found.enabled);
}

export async function syncPaymentMethodsFromApi(): Promise<PaymentMethodInfo[]> {
  try {
    const res = await request<{ data?: PaymentMethodInfo[] }>('/v1/payment-methods', { method: 'GET' });
    const list = Array.isArray((res as any)?.data?.data)
      ? (res as any).data.data
      : Array.isArray(res?.data)
        ? res.data
        : null;
    if (list && list.length > 0) {
      localStorage.setItem(PAYMENT_METHODS_KEY, JSON.stringify(list));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_PAYMENTS, { detail: list }));
      return list;
    }
  } catch {}
  return getLivePaymentMethods();
}

export async function saveLivePaymentMethods(methods: PaymentMethodInfo[]): Promise<{ success: boolean; error?: string }> {
  try {
    await request('/v1/admin/payment-methods', { method: 'PUT', body: JSON.stringify({ data: methods }) });
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed saving payment methods' };
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PAYMENT_METHODS_KEY, JSON.stringify(methods));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_PAYMENTS, { detail: methods }));
    } catch {}
  }
  return { success: true };
}

export function subscribePaymentMethods(callback: (methods: PaymentMethodInfo[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => callback((e as CustomEvent<PaymentMethodInfo[]>).detail);
  window.addEventListener(ADMIN_EVENT_PAYMENTS, handler);
  return () => window.removeEventListener(ADMIN_EVENT_PAYMENTS, handler);
}

const DEFAULT_PRICING_CONFIG: StorePricingConfig = {
  priceOnRequestMode: 'off',
  requireWhatsAppConfirmAtCheckout: true,
};

export function getLivePricingConfig(): StorePricingConfig {
  if (typeof window === 'undefined') return DEFAULT_PRICING_CONFIG;
  try {
    const raw = localStorage.getItem(PRICING_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        priceOnRequestMode: parsed?.priceOnRequestMode || 'off',
        requireWhatsAppConfirmAtCheckout: parsed?.requireWhatsAppConfirmAtCheckout ?? true,
      };
    }
  } catch {}
  return DEFAULT_PRICING_CONFIG;
}

export async function syncPricingConfigFromApi(): Promise<StorePricingConfig> {
  try {
    const res = await request<{ data?: StorePricingConfig[] }>('/v1/pricing-config', { method: 'GET' });
    if (Array.isArray(res?.data) && res.data.length > 0) {
      const cfg: StorePricingConfig = {
        priceOnRequestMode: res.data[0]?.priceOnRequestMode || 'off',
        requireWhatsAppConfirmAtCheckout: res.data[0]?.requireWhatsAppConfirmAtCheckout ?? true,
      };
      localStorage.setItem(PRICING_CONFIG_KEY, JSON.stringify(cfg));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_PRICING, { detail: cfg }));
      return cfg;
    }
  } catch {}
  return getLivePricingConfig();
}

export async function saveLivePricingConfig(cfg: StorePricingConfig): Promise<{ success: boolean; error?: string }> {
  try {
    await request('/v1/admin/pricing-config', { method: 'PUT', body: JSON.stringify({ data: [cfg] }) });
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed saving pricing settings' };
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PRICING_CONFIG_KEY, JSON.stringify(cfg));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_PRICING, { detail: cfg }));
    } catch {}
  }
  return { success: true };
}

export function subscribePricingConfig(callback: (cfg: StorePricingConfig) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => callback((e as CustomEvent<StorePricingConfig>).detail);
  window.addEventListener(ADMIN_EVENT_PRICING, handler);
  return () => window.removeEventListener(ADMIN_EVENT_PRICING, handler);
}

export async function bulkSaveProducts(updatedList: Product[]): Promise<{ success: boolean; updatedCount: number }> {
  const stamped = updatedList.map((p) => ({ ...p, updatedAt: new Date().toISOString() }));
  const all = getLiveProducts();
  const byId = new Map(stamped.map((p) => [p.id, p]));
  const merged = all.map((p) => byId.get(p.id) || p);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PRODUCTS_KEY, JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_PRODUCTS, { detail: merged }));
      invalidateProductCache();
    } catch {}
  }
  let okCount = 0;
  for (const p of stamped) {
    const res = await saveSingleProduct(p, false);
    if (res.success) okCount++;
  }
  return { success: okCount > 0, updatedCount: stamped.length };
}

export function mergeHomeSections(raw?: Partial<HomeSectionsConfig> | null): HomeSectionsConfig {
  const fb = defaultHomeSections as HomeSectionsConfig;
  if (!raw || typeof raw !== 'object') return fb;
  return {
    accessories: { ...fb.accessories, ...(raw.accessories || {}) },
    batteries: { ...fb.batteries, ...(raw.batteries || {}) },
    featured: { ...fb.featured, ...(raw.featured || {}) },
    trust: {
      ...fb.trust!,
      ...(raw.trust || {}),
      items: Array.isArray(raw.trust?.items) && raw.trust.items.length > 0 ? raw.trust.items : fb.trust!.items,
    },
    whatsappOrder: {
      ...fb.whatsappOrder!,
      ...(raw.whatsappOrder || {}),
      images: Array.isArray(raw.whatsappOrder?.images) && raw.whatsappOrder.images.length > 0 ? raw.whatsappOrder.images : fb.whatsappOrder!.images,
    },
    about: {
      ...fb.about!,
      ...(raw.about || {}),
      approaches: Array.isArray(raw.about?.approaches) && raw.about.approaches.length > 0 ? raw.about.approaches : fb.about!.approaches,
    },
    contact: {
      ...fb.contact!,
      ...(raw.contact || {}),
      email:
        !raw.contact?.email || raw.contact.email === 'tyrelinkcin@gmail.com'
          ? fb.contact!.email
          : raw.contact.email,
      phones: Array.isArray(raw.contact?.phones) && raw.contact.phones.length > 0 ? raw.contact.phones : fb.contact!.phones,
      gallery: Array.isArray(raw.contact?.gallery) && raw.contact.gallery.length > 0 ? raw.contact.gallery : fb.contact!.gallery,
    },
    faq: {
      ...fb.faq!,
      ...(raw.faq || {}),
      items: Array.isArray(raw.faq?.items) && raw.faq.items.length > 0 ? raw.faq.items : fb.faq!.items,
    },
  };
}

export function getLiveHomeSections(): HomeSectionsConfig {
  const fallback = mergeHomeSections(null);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(HOME_SECTIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.accessories && parsed?.batteries && parsed?.featured) {
        return mergeHomeSections(parsed as Partial<HomeSectionsConfig>);
      }
    }
  } catch {}
  return fallback;
}

let homeSectionsInFlight: Promise<HomeSectionsConfig> | null = null;
let homeSectionsCache: { value: HomeSectionsConfig; expiresAt: number } | null = null;

export async function syncHomeSectionsFromApi(): Promise<HomeSectionsConfig> {
  if (homeSectionsCache && Date.now() < homeSectionsCache.expiresAt) {
    return homeSectionsCache.value;
  }
  if (homeSectionsInFlight) {
    return homeSectionsInFlight;
  }
  homeSectionsInFlight = (async () => {
    try {
      const res = await request<{ data?: HomeSectionsConfig[] }>('/v1/home-sections', { method: 'GET' });
      if (Array.isArray(res?.data) && res.data.length > 0 && res.data[0]?.accessories) {
        const cfg = mergeHomeSections(res.data[0]);
        homeSectionsCache = { value: cfg, expiresAt: Date.now() + 15_000 };
        localStorage.setItem(HOME_SECTIONS_KEY, JSON.stringify(cfg));
        window.dispatchEvent(new CustomEvent(ADMIN_EVENT_HOME_SECTIONS, { detail: cfg }));
        return cfg;
      }
    } catch {} finally {
      homeSectionsInFlight = null;
    }
    return getLiveHomeSections();
  })();
  return homeSectionsInFlight;
}

export async function uploadOptimizedImage(dataUrl: string): Promise<string> {
  try {
    const res = await request<{ url?: string }>('/v1/admin/upload-image', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    });
    if (res?.url && res.url.startsWith('/')) {
      return res.url;
    }
  } catch {}
  return dataUrl;
}

export async function saveLiveHomeSections(cfg: HomeSectionsConfig): Promise<{ success: boolean; error?: string }> {
  try {
    await request('/v1/admin/home-sections', { method: 'PUT', body: JSON.stringify({ data: [cfg] }) });
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed saving home sections' };
  }
  if (typeof window !== 'undefined') {
    try {
      homeSectionsCache = { value: cfg, expiresAt: Date.now() + 15_000 };
      localStorage.setItem(HOME_SECTIONS_KEY, JSON.stringify(cfg));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_HOME_SECTIONS, { detail: cfg }));
    } catch {}
  }
  return { success: true };
}

export function subscribeHomeSections(callback: (cfg: HomeSectionsConfig) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => callback((e as CustomEvent<HomeSectionsConfig>).detail);
  window.addEventListener(ADMIN_EVENT_HOME_SECTIONS, handler);
  return () => window.removeEventListener(ADMIN_EVENT_HOME_SECTIONS, handler);
}
