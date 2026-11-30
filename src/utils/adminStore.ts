import type { AdminSession, BrandInfo, CampaignsData, CategoryInfo, FlashSaleConfig, HomeSectionsConfig, PaymentMethodInfo, Product, StorePricingConfig } from '../types';
import defaultCampaigns from '../data/campaigns.json';
import defaultProducts from '../data/products.json';
import defaultBrands from '../data/brands.json';
import defaultCategories from '../data/categories.json';
import defaultPaymentMethods from '../data/paymentMethods.json';
import defaultHomeSections from '../data/homeSections.json';
import { request, isBackendUnavailableError, clearStoredToken } from '../services/apiClient';
import { createAdminProduct, updateAdminProduct, deleteAdminProduct, saveCampaignsToApi, invalidateProductCache } from '../services/productService';

const SESSION_KEY = 'tyrelink_admin_session_v2';
const CAMPAIGNS_KEY = 'tyrelink_campaigns_override_v2';
const PRODUCTS_KEY = 'tyrelink_products_override_v2';
const BRANDS_KEY = 'tyrelink_brands_override_v1';
const CATEGORIES_KEY = 'tyrelink_categories_override_v1';
const PAYMENT_METHODS_KEY = 'tyrelink_payment_methods_override_v1';
const PRICING_CONFIG_KEY = 'tyrelink_pricing_config_v1';
const HOME_SECTIONS_KEY = 'tyrelink_home_sections_override_v1';

// Custom Event Names
export const ADMIN_EVENT_AUTH = 'tyrelink:admin-auth-changed';
export const ADMIN_EVENT_CAMPAIGNS = 'tyrelink:campaigns-updated';
export const ADMIN_EVENT_PRODUCTS = 'tyrelink:products-updated';
export const ADMIN_EVENT_BRANDS = 'tyrelink:brands-updated';
export const ADMIN_EVENT_CATEGORIES = 'tyrelink:categories-updated';
export const ADMIN_EVENT_PAYMENTS = 'tyrelink:payment-methods-updated';
export const ADMIN_EVENT_PRICING = 'tyrelink:pricing-config-updated';
export const ADMIN_EVENT_HOME_SECTIONS = 'tyrelink:home-sections-updated';

export function getAdminSession(): AdminSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session: AdminSession = JSON.parse(raw);

    // Non-secret UI state only; real authorization relies on HttpOnly session cookie (12h expiry)
    clearStoredToken();
    const MAX_AGE = 12 * 60 * 60 * 1000;
    if (!session.loginTime || Date.now() - session.loginTime > MAX_AGE) {
      clearAdminSession();
      return null;
    }
    return session;
  } catch (err) {
    console.error('Failed to parse admin session', err);
    return null;
  }
}

export function saveAdminSession(session: AdminSession): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    window.dispatchEvent(new CustomEvent(ADMIN_EVENT_AUTH, { detail: session }));
  } catch (err) {
    console.error('Failed to save admin session', err);
  }
}

export function clearAdminSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(SESSION_KEY);
    clearStoredToken();
    window.dispatchEvent(new CustomEvent(ADMIN_EVENT_AUTH, { detail: null }));
  } catch (err) {
    console.error('Failed to clear admin session', err);
  }
}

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

export function subscribeAdmin(callback: (session: AdminSession | null) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handler = (e: Event) => {
    const custom = e as CustomEvent<AdminSession | null>;
    callback(custom.detail);
  };

  window.addEventListener(ADMIN_EVENT_AUTH, handler);
  return () => window.removeEventListener(ADMIN_EVENT_AUTH, handler);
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
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(data));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_CAMPAIGNS, { detail: data }));
    } catch (e) {
      console.warn('Local campaign storage error', e);
    }
  }
  const apiRes = await saveCampaignsToApi(data);
  if (!apiRes.success) {
    if (apiRes.isOfflineFallback && getAdminSession()) {
      return { success: true };
    }
    return {
      success: false,
      error: apiRes.error || 'Saved in browser only. Sign in and ensure API is connected to persist.',
    };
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
  const payload = {
    ...stampedProduct,
    size: stampedProduct.specs?.['Size'] || (stampedProduct as any).size || '',
  };

  const apiRes = isNew
    ? await createAdminProduct(payload)
    : await updateAdminProduct(stampedProduct.id, payload);

  const savedProduct = apiRes.product || product;
  const allProducts = getLiveProducts();
  const updatedList = isNew
    ? [savedProduct, ...allProducts.filter((p) => p.id !== savedProduct.id)]
    : allProducts.map((p) => (p.id === savedProduct.id ? savedProduct : p));
  setLocalProductsCache(updatedList);

  if (!apiRes.success) {
    if (apiRes.isOfflineFallback && getAdminSession()) {
      return { success: true, product: savedProduct };
    }
    return {
      success: false,
      error: apiRes.error || 'Saved in this browser only. Sign in and connect the API to publish.',
    };
  }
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

  const res = await deleteAdminProduct(productId, permanent);
  if (!res.success) {
    if (res.isOfflineFallback && getAdminSession()) {
      return { success: true };
    }
    return { success: false, error: res.error || 'Could not remove from backend database' };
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

const LEGACY_CATEGORY_IMAGE_FIX: Record<string, string> = {
  '/images/legacy/u-h-wheel.webp': '/images/brands/dunlop.svg',
  '/images/legacy/yes-tube-sri-lanka.webp': '/images/legacy/DSI-TYRE-SRI-LANKA.jpg',
  '/images/legacy/jcb-tyre.webp': '/images/legacy/hankook-tyres.png',
};

function normalizeBrandLogos(list: BrandInfo[]): BrandInfo[] {
  const defaults = defaultBrands as BrandInfo[];
  return list.map((b) => {
    const fixed = b.image ? LEGACY_CATEGORY_IMAGE_FIX[b.image] : undefined;
    if (fixed) return { ...b, image: fixed };
    if (!b.image || !b.image.trim()) {
      const defMatch = defaults.find(
        (d) => d.id.toLowerCase() === (b.id || '').toLowerCase() || d.name.toLowerCase() === (b.name || '').toLowerCase()
      );
      if (defMatch?.image) return { ...b, image: defMatch.image };
    }
    return b;
  });
}

export function getLiveBrands(): BrandInfo[] {
  return normalizeBrandLogos(readLocalList<BrandInfo>(BRANDS_KEY, defaultBrands as BrandInfo[]));
}

export function getLiveCategories(): CategoryInfo[] {
  return readLocalList<CategoryInfo>(CATEGORIES_KEY, defaultCategories as CategoryInfo[]);
}

export async function syncBrandsFromApi(): Promise<BrandInfo[]> {
  try {
    const res = await request<{ data?: BrandInfo[] }>('/v1/brands', { method: 'GET' });
    if (Array.isArray(res?.data) && res.data.length > 0) {
      const normalized = normalizeBrandLogos(res.data);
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
      localStorage.setItem(CATEGORIES_KEY, JSON.stringify(res.data));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_CATEGORIES, { detail: res.data }));
      return res.data;
    }
  } catch {}
  return getLiveCategories();
}

export async function saveLiveBrands(brands: BrandInfo[]): Promise<{ success: boolean; error?: string }> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(BRANDS_KEY, JSON.stringify(brands));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_BRANDS, { detail: brands }));
    } catch {}
  }
  try {
    await request('/v1/admin/brands', { method: 'PUT', body: JSON.stringify({ data: brands }) });
    return { success: true };
  } catch (err: any) {
    if (isBackendUnavailableError(err) && getAdminSession()) return { success: true };
    return { success: false, error: err?.message || 'Failed saving brands' };
  }
}

export async function saveLiveCategories(categories: CategoryInfo[]): Promise<{ success: boolean; error?: string }> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_CATEGORIES, { detail: categories }));
    } catch {}
  }
  try {
    await request('/v1/admin/categories', { method: 'PUT', body: JSON.stringify({ data: categories }) });
    return { success: true };
  } catch (err: any) {
    if (isBackendUnavailableError(err) && getAdminSession()) return { success: true };
    return { success: false, error: err?.message || 'Failed saving categories' };
  }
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
    if (Array.isArray(res?.data) && res.data.length > 0) {
      localStorage.setItem(PAYMENT_METHODS_KEY, JSON.stringify(res.data));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_PAYMENTS, { detail: res.data }));
      return res.data;
    }
  } catch {}
  return getLivePaymentMethods();
}

export async function saveLivePaymentMethods(methods: PaymentMethodInfo[]): Promise<{ success: boolean; error?: string }> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PAYMENT_METHODS_KEY, JSON.stringify(methods));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_PAYMENTS, { detail: methods }));
    } catch {}
  }
  try {
    await request('/v1/admin/payment-methods', { method: 'PUT', body: JSON.stringify({ data: methods }) });
    return { success: true };
  } catch (err: any) {
    if (isBackendUnavailableError(err) && getAdminSession()) return { success: true };
    return { success: false, error: err?.message || 'Failed saving payment methods' };
  }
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
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PRICING_CONFIG_KEY, JSON.stringify(cfg));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_PRICING, { detail: cfg }));
    } catch {}
  }
  try {
    await request('/v1/admin/pricing-config', { method: 'PUT', body: JSON.stringify({ data: [cfg] }) });
    return { success: true };
  } catch (err: any) {
    if (isBackendUnavailableError(err) && getAdminSession()) return { success: true };
    return { success: false, error: err?.message || 'Failed saving pricing settings' };
  }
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

export function getLiveHomeSections(): HomeSectionsConfig {
  const fallback = defaultHomeSections as HomeSectionsConfig;
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(HOME_SECTIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.accessories && parsed?.batteries && parsed?.featured) {
        return parsed as HomeSectionsConfig;
      }
    }
  } catch {}
  return fallback;
}

export async function syncHomeSectionsFromApi(): Promise<HomeSectionsConfig> {
  try {
    const res = await request<{ data?: HomeSectionsConfig[] }>('/v1/home-sections', { method: 'GET' });
    if (Array.isArray(res?.data) && res.data.length > 0 && res.data[0]?.accessories) {
      const cfg = res.data[0];
      localStorage.setItem(HOME_SECTIONS_KEY, JSON.stringify(cfg));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_HOME_SECTIONS, { detail: cfg }));
      return cfg;
    }
  } catch {}
  return getLiveHomeSections();
}

export async function saveLiveHomeSections(cfg: HomeSectionsConfig): Promise<{ success: boolean; error?: string }> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(HOME_SECTIONS_KEY, JSON.stringify(cfg));
      window.dispatchEvent(new CustomEvent(ADMIN_EVENT_HOME_SECTIONS, { detail: cfg }));
    } catch {}
  }
  try {
    await request('/v1/admin/home-sections', { method: 'PUT', body: JSON.stringify({ data: [cfg] }) });
    return { success: true };
  } catch (err: any) {
    if (isBackendUnavailableError(err) && getAdminSession()) return { success: true };
    return { success: false, error: err?.message || 'Failed saving home sections' };
  }
}

export function subscribeHomeSections(callback: (cfg: HomeSectionsConfig) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => callback((e as CustomEvent<HomeSectionsConfig>).detail);
  window.addEventListener(ADMIN_EVENT_HOME_SECTIONS, handler);
  return () => window.removeEventListener(ADMIN_EVENT_HOME_SECTIONS, handler);
}
