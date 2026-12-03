import React, { useEffect, useState } from 'react';
import productsSeed from '@catalog/products';
import defaultCampaigns from '../../data/campaigns.json';
import { request } from '../../services/apiClient';
import {
  invalidateDeliveryRateCache,
  getFlatDeliveryRate,
  type Review,
  type DeliveryRate,
} from '../../services/customerService';
import {
  fetchAdminStats,
  fetchCampaignsFromApi,
  deleteAdminReview,
  invalidateProductCache,
  type AdminStatsSummary,
} from '../../services/productService';
import {
  fetchAdminLeads,
  updateOrderLead,
  deleteOrderLead,
  type AdminLeadRecord,
} from '../../services/leadService';
import {
  saveCampaignsData,
  exportDatabaseBackup,
  clearAdminSession,
  getLiveProducts,
  getCampaignsData,
  getLiveBrands,
  getLiveCategories,
  saveLiveBrands,
  saveLiveCategories,
  syncBrandsFromApi,
  syncCategoriesFromApi,
  getLivePaymentMethods,
  saveLivePaymentMethods,
  syncPaymentMethodsFromApi,
  getLivePricingConfig,
  saveLivePricingConfig,
  syncPricingConfigFromApi,
  bulkSaveProducts,
  getLiveHomeSections,
  saveLiveHomeSections,
  syncHomeSectionsFromApi,
} from '../../utils/adminStore';
import { compressProductImageFile } from '../../utils/imageCompress';
import { logoutAdmin } from '../../services/authService';
import type { BrandInfo, CampaignsData, CategoryInfo, HomeSectionsConfig, PaymentMethodInfo, Product, StorePricingConfig } from '../../types';
import ProductEditorModal from './ProductEditorModal';
import AdminLeadsModal from './AdminLeadsModal';
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Zap,
  Star,
  Truck,
  ShieldCheck,
  Plus,
  Search,
  RefreshCw,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Trash2,
  Eye,
  Download,
  ExternalLink,
  MessageCircle,
  Save,
  Flame,
  Banknote,
  Boxes,
  Calendar,
  Clock,
  SlidersHorizontal,
  Award,
  FolderTree,
  Upload,
  Image as ImageIcon,
  CreditCard,
  Percent,
  FileSpreadsheet,
} from 'lucide-react';

type AdminProductItem = Product & {
  published?: boolean;
  size?: string;
  sku?: string;
};

type TabKey =
  | 'overview'
  | 'catalog'
  | 'taxonomy'
  | 'payments'
  | 'pricing'
  | 'sections'
  | 'orders'
  | 'campaigns'
  | 'reviews'
  | 'delivery';

const LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'dispatched',
  'delivered',
  'cancelled',
  'spam',
] as const;

export default function MerchantWorkspace() {
  const [tab, setTab] = useState<TabKey>('overview');
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'info' | 'ok' | 'err' } | null>(null);

  // Core Data
  const [stats, setStats] = useState<AdminStatsSummary | null>(null);
  const [items, setItems] = useState<AdminProductItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [leads, setLeads] = useState<AdminLeadRecord[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [flatRate, setFlatRate] = useState<DeliveryRate>({
    town: 'Islandwide',
    fee: 450,
    estimate: '1–3 working days islandwide',
  });
  const [campaigns, setCampaigns] = useState<CampaignsData>(defaultCampaigns as CampaignsData);

  // Filters & Modals
  const [catalogSearch, setCatalogSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out' | 'unpublished'>('all');
  const [leadFilter, setLeadFilter] = useState('all');
  const [leadSearch, setLeadSearch] = useState('');
  const [leadDateFilter, setLeadDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [leadPaymentFilter, setLeadPaymentFilter] = useState('all');
  const [repeatBuyersOnly, setRepeatBuyersOnly] = useState(false);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProductItem | null>(null);
  const [previewItem, setPreviewItem] = useState<AdminProductItem | null>(null);
  const [leadsModalOpen, setLeadsModalOpen] = useState(false);

  // Flat Islandwide Delivery Form
  const [rateForm, setRateForm] = useState<{ fee: number; estimate: string }>({
    fee: 450,
    estimate: '1–3 working days islandwide',
  });

  // Brands & Categories Management
  const [brandsList, setBrandsList] = useState<BrandInfo[]>([]);
  const [categoriesList, setCategoriesList] = useState<CategoryInfo[]>([]);
  const [editingBrandId, setEditingBrandId] = useState<string | null>(null);
  const [brandForm, setBrandForm] = useState<{ name: string; image: string; description: string }>({
    name: '',
    image: '',
    description: '',
  });
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catForm, setCatForm] = useState<{ name: string; sinhalaName: string; image: string; description: string }>({
    name: '',
    sinhalaName: '',
    image: '',
    description: '',
  });
  const [uploadingTaxImg, setUploadingTaxImg] = useState<'brand' | 'category' | 'payment' | null>(null);

  // Payment Methods Management
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodInfo[]>([]);
  const [pricingConfig, setPricingConfig] = useState<StorePricingConfig>(() => getLivePricingConfig());
  const [bulkScope, setBulkScope] = useState<'all' | 'brand' | 'category'>('all');
  const [bulkTarget, setBulkTarget] = useState<string>('');
  const [bulkPercent, setBulkPercent] = useState<number>(5);
  const [bulkRound100, setBulkRound100] = useState<boolean>(true);
  const [csvUpdates, setCsvUpdates] = useState<Array<{ product: AdminProductItem; newPrice: number; newOriginalPrice?: number }>>([]);
  const [applyingBulk, setApplyingBulk] = useState(false);
  const [homeSections, setHomeSections] = useState<HomeSectionsConfig>(() => getLiveHomeSections());
  const [savingSections, setSavingSections] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [paymentForm, setPaymentForm] = useState<{
    name: string;
    image: string;
    badgeText: string;
    url: string;
    description: string;
    isInstallment: boolean;
    installmentCount: number;
    enabled: boolean;
  }>({
    name: '',
    image: '',
    badgeText: '',
    url: '',
    description: '',
    isInstallment: false,
    installmentCount: 3,
    enabled: true,
  });

  const notify = (text: string, tone: 'info' | 'ok' | 'err' = 'info') => {
    setMessage({ text, tone });
  };

  async function loadAll(showNotice = false): Promise<boolean> {
    setBusy(true);
    try {
      const [catalogRes, statsRes, campRes] = await Promise.all([
        request<{ data: AdminProductItem[] }>('/v1/admin/catalog'),
        fetchAdminStats().catch(() => null),
        fetchCampaignsFromApi().catch(() => null),
      ]);

      setItems(Array.isArray(catalogRes?.data) ? catalogRes.data : []);
      if (statsRes) setStats(statsRes);
      if (campRes) setCampaigns(campRes);
      setLive(true);
      if (showNotice) notify('Store data refreshed.', 'ok');
      return true;
    } catch (e: any) {
      setLive(false);
      setItems([]);
      notify('The store API is unavailable. Refresh to reconnect.', 'err');
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    setBrandsList(getLiveBrands());
    setCategoriesList(getLiveCategories());
    setPaymentMethods(getLivePaymentMethods());
    syncBrandsFromApi().then(setBrandsList).catch(() => {});
    syncCategoriesFromApi().then(setCategoriesList).catch(() => {});
    syncPaymentMethodsFromApi().then(setPaymentMethods).catch(() => {});
    syncPricingConfigFromApi().then(setPricingConfig).catch(() => {});
    syncHomeSectionsFromApi().then(setHomeSections).catch(() => {});
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab') as TabKey | null;
    loadAll(false).then((connected) => {
      if (requestedTab && ['overview', 'catalog', 'taxonomy', 'payments', 'orders', 'campaigns', 'reviews', 'delivery'].includes(requestedTab)) {
        loadTabDetails(requestedTab, connected);
      }
    });
  }, []);

  async function loadTabDetails(next: TabKey, forceLive?: boolean) {
    setTab(next);
    const isLiveMode = forceLive ?? live;
    if (!isLiveMode) return;
    setBusy(true);
    try {
      if (next === 'overview') {
        const s = await fetchAdminStats();
        setStats(s);
      } else if (next === 'catalog') {
        const res = await request<{ data: AdminProductItem[] }>('/v1/admin/catalog');
        setItems(res.data || []);
      } else if (next === 'orders') {
        const l = await fetchAdminLeads();
        setLeads(l);
        const draft: Record<string, string> = {};
        l.forEach((x) => {
          draft[x.id] = x.adminNotes || '';
        });
        setNotesDraft(draft);
      } else if (next === 'campaigns') {
        const c = await fetchCampaignsFromApi();
        if (c) setCampaigns(c);
      } else if (next === 'reviews') {
        const r = await request<{ data: Review[] }>('/v1/admin/reviews');
        setReviews(r.data || []);
      } else if (next === 'delivery') {
        const fr = await getFlatDeliveryRate();
        setFlatRate(fr);
        setRateForm({ fee: fr.fee, estimate: fr.estimate });
      }
    } catch (e: any) {
      notify(e?.message || 'Failed loading tab data', 'err');
    } finally {
      setBusy(false);
    }
  }

  function editCatalogCell(id: string, key: string, value: unknown) {
    setItems((prev) => prev.map((p) => (p.id === id ? { ...p, [key]: value } : p)));
    setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  async function saveCatalogEdits() {
    const changed = items.filter((p) => selectedIds.includes(p.id));
    if (changed.length === 0) {
      notify('Select or edit at least 1 product row first.', 'info');
      return;
    }
    if (!live) return notify('Reconnect to the store API to save changes.', 'err');
    setBusy(true);
    try {
      await request('/v1/admin/catalog', {
        method: 'PUT',
        body: JSON.stringify({
          items: changed.map((p) => ({
            id: p.id,
            price: Number(p.price),
            stockCount: Number(p.stockCount ?? (p.inStock ? 5 : 0)),
            published: p.published !== false,
            manufactureDate: p.specs?.['Manufacture date'] || '',
          })),
        }),
      });
      setSelectedIds([]);
      invalidateProductCache();
      await loadAll(false);
      notify(`Saved ${changed.length} product update(s).`, 'ok');
      const s = await fetchAdminStats().catch(() => null);
      if (s) setStats(s);
    } catch (e: any) {
      notify(e?.message || 'Failed saving catalog edits', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCampaigns() {
    setBusy(true);
    try {
      const res = await saveCampaignsData(campaigns);
      if (!res.success) throw new Error(res.error);
      notify('Flash Deals & Trending items updated.', 'ok');
    } catch (e: any) {
      notify(e?.message || 'Failed updating campaigns', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewModerate(id: string, status: Review['status']) {
    if (!live) return notify('Reconnect to the store API to save changes.', 'err');
    setBusy(true);
    try {
      await request(`/v1/admin/reviews/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      setReviews((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
      notify(`Review marked ${status} and product rating recalculated.`, 'ok');
    } catch (e: any) {
      notify(e?.message || 'Could not moderate review', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewDelete(id: string) {
    if (!window.confirm('Delete this customer review permanently?')) return;
    if (!live) return notify('Reconnect to the store API to save changes.', 'err');
    setBusy(true);
    try {
      await deleteAdminReview(id);
      setReviews((prev) => prev.filter((r) => r.id !== id));
      notify('Review deleted permanently.', 'ok');
    } catch (e: any) {
      notify(e?.message || 'Failed deleting review', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleRateSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextRate: DeliveryRate = {
      town: 'Islandwide',
      fee: Number(rateForm.fee),
      estimate: rateForm.estimate.trim() || '1–3 working days islandwide',
    };
    if (!live) return notify('Reconnect to the store API to save changes.', 'err');
    setBusy(true);
    try {
      await request('/v1/admin/delivery-rates', {
        method: 'PUT',
        body: JSON.stringify(nextRate),
      });
      invalidateDeliveryRateCache();
      const updated = await getFlatDeliveryRate();
      setFlatRate(updated);
      setStats((s) => (s ? { ...s, flatDeliveryFee: updated.fee } : s));
      notify(`Saved uniform islandwide delivery fee (Rs. ${updated.fee.toLocaleString()}).`, 'ok');
    } catch (e: any) {
      notify(e?.message || 'Failed saving delivery rate', 'err');
    } finally {
      setBusy(false);
    }
  }

  const handleSignOut = async () => {
    await logoutAdmin();
    clearAdminSession();
    window.location.href = '/admin';
  };

  const filteredItems = items.filter((p) => {
    if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
    const stk = Number(p.stockCount ?? (p.inStock ? 5 : 0));
    if (stockFilter === 'low' && !(p.inStock && stk > 0 && stk <= 3)) return false;
    if (stockFilter === 'out' && p.inStock && stk > 0) return false;
    if (stockFilter === 'unpublished' && p.published !== false) return false;
    if (!catalogSearch.trim()) return true;
    const q = catalogSearch.toLowerCase();
    return `${p.title} ${p.brand} ${p.category} ${p.size || ''} ${p.sku || ''}`.toLowerCase().includes(q);
  });

  const phoneCounts = leads.reduce<Record<string, number>>((acc, l) => {
    const p = (l.phone1 || '').replace(/\D/g, '').slice(-9);
    if (p) acc[p] = (acc[p] || 0) + 1;
    return acc;
  }, {});
  const uniqueCustomerCount = Object.keys(phoneCounts).length;
  const repeatCustomerCount = Object.values(phoneCounts).filter((c) => c > 1).length;

  const filteredLeads = leads.filter((l) => {
    if (leadFilter !== 'all' && l.status !== leadFilter) return false;
    if (leadPaymentFilter !== 'all' && (l.paymentMethod || '') !== leadPaymentFilter) return false;
    if (repeatBuyersOnly) {
      const p = (l.phone1 || '').replace(/\D/g, '').slice(-9);
      if (!p || (phoneCounts[p] || 0) < 2) return false;
    }
    if (leadDateFilter !== 'all') {
      const ts = new Date(l.timestamp || l.createdAt || '').getTime();
      if (!Number.isNaN(ts)) {
        const ageDays = (Date.now() - ts) / 86400000;
        if (leadDateFilter === 'today' && ageDays > 1) return false;
        if (leadDateFilter === '7d' && ageDays > 7) return false;
        if (leadDateFilter === '30d' && ageDays > 30) return false;
      }
    }
    if (!leadSearch.trim()) return true;
    const q = leadSearch.toLowerCase();
    return `${l.orderRef} ${l.customerName} ${l.phone1} ${l.address}`.toLowerCase().includes(q);
  });

  const filteredRevenue = filteredLeads.reduce((sum, l) => sum + Number(l.grandTotal ?? l.price ?? 0), 0);
  const avgOrderValue = filteredLeads.length > 0 ? Math.round(filteredRevenue / filteredLeads.length) : 0;
  const paymentMethodsInLeads = Array.from(new Set(leads.map((l) => l.paymentMethod).filter(Boolean)));

  const isAuthorized = live;
  const outOfStockCount = stats?.outOfStockProducts ?? items.filter((p) => !p.inStock).length;
  const flashDealCount = stats?.flashDealCount ?? items.filter((p) => p.isFlashDeal).length;

  async function handleSaveBrandForm(e: React.FormEvent) {
    e.preventDefault();
    const name = brandForm.name.trim();
    const image = brandForm.image.trim();
    if (!name || !image) return notify('Brand name and logo image are required.', 'err');

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const nextList = editingBrandId
      ? brandsList.map((b) =>
          b.id === editingBrandId ? { ...b, name, image, description: brandForm.description.trim() } : b
        )
      : [...brandsList, { id: slug || `brand-${Date.now()}`, name, image, description: brandForm.description.trim() }];

    setBusy(true);
    const res = await saveLiveBrands(nextList);
    setBusy(false);
    if (!res.success) return notify(res.error || 'Could not save brand', 'err');
    setBrandsList(nextList);
    setEditingBrandId(null);
    setBrandForm({ name: '', image: '', description: '' });
    notify(editingBrandId ? `Updated brand "${name}".` : `Added brand "${name}".`, 'ok');
  }

  async function handleDeleteBrand(b: BrandInfo) {
    if (!window.confirm(`Delete brand "${b.name}"?`)) return;
    const nextList = brandsList.filter((x) => x.id !== b.id);
    setBusy(true);
    const res = await saveLiveBrands(nextList);
    setBusy(false);
    if (!res.success) return notify(res.error || 'Could not delete brand', 'err');
    setBrandsList(nextList);
    if (editingBrandId === b.id) {
      setEditingBrandId(null);
      setBrandForm({ name: '', image: '', description: '' });
    }
    notify(`Deleted brand "${b.name}".`, 'ok');
  }

  async function handleSaveCategoryForm(e: React.FormEvent) {
    e.preventDefault();
    const name = catForm.name.trim();
    const image = catForm.image.trim();
    if (!name || !image) return notify('Category name and image are required.', 'err');

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const nextList = editingCatId
      ? categoriesList.map((c) =>
          c.id === editingCatId
            ? { ...c, name, sinhalaName: catForm.sinhalaName.trim() || name, image, description: catForm.description.trim() }
            : c
        )
      : [
          ...categoriesList,
          {
            id: slug || `cat-${Date.now()}`,
            name,
            sinhalaName: catForm.sinhalaName.trim() || name,
            icon: 'CircleDot',
            image,
            description: catForm.description.trim(),
            itemCount: 0,
          },
        ];

    setBusy(true);
    const res = await saveLiveCategories(nextList);
    setBusy(false);
    if (!res.success) return notify(res.error || 'Could not save category', 'err');
    setCategoriesList(nextList);
    setEditingCatId(null);
    setCatForm({ name: '', sinhalaName: '', image: '', description: '' });
    notify(editingCatId ? `Updated category "${name}".` : `Added category "${name}".`, 'ok');
  }

  async function handleDeleteCategory(c: CategoryInfo) {
    if (!window.confirm(`Delete category "${c.name}"?`)) return;
    const nextList = categoriesList.filter((x) => x.id !== c.id);
    setBusy(true);
    const res = await saveLiveCategories(nextList);
    setBusy(false);
    if (!res.success) return notify(res.error || 'Could not delete category', 'err');
    setCategoriesList(nextList);
    if (editingCatId === c.id) {
      setEditingCatId(null);
      setCatForm({ name: '', sinhalaName: '', image: '', description: '' });
    }
    notify(`Deleted category "${c.name}".`, 'ok');
  }

  async function handleSavePaymentForm(e: React.FormEvent) {
    e.preventDefault();
    const name = paymentForm.name.trim();
    if (!name) return notify('Payment method name is required.', 'err');

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const entry: PaymentMethodInfo = {
      id: editingPaymentId || slug || `pay-${Date.now()}`,
      name,
      image: paymentForm.image.trim(),
      badgeText: paymentForm.badgeText.trim(),
      url: paymentForm.url.trim(),
      description: paymentForm.description.trim(),
      isInstallment: paymentForm.isInstallment,
      installmentCount: paymentForm.isInstallment ? Math.max(2, Number(paymentForm.installmentCount) || 3) : undefined,
      enabled: paymentForm.enabled,
    };

    const nextList = editingPaymentId
      ? paymentMethods.map((m) => (m.id === editingPaymentId ? entry : m))
      : [...paymentMethods, entry];

    setBusy(true);
    const res = await saveLivePaymentMethods(nextList);
    setBusy(false);
    if (!res.success) return notify(res.error || 'Could not save payment method', 'err');
    setPaymentMethods(nextList);
    setEditingPaymentId(null);
    setPaymentForm({ name: '', image: '', badgeText: '', url: '', description: '', isInstallment: false, installmentCount: 3, enabled: true });
    notify(editingPaymentId ? `Updated "${name}".` : `Added "${name}".`, 'ok');
  }

  async function handleTogglePaymentEnabled(m: PaymentMethodInfo) {
    const nextList = paymentMethods.map((x) => (x.id === m.id ? { ...x, enabled: !x.enabled } : x));
    setBusy(true);
    const res = await saveLivePaymentMethods(nextList);
    setBusy(false);
    if (!res.success) return notify(res.error || 'Could not update payment method', 'err');
    setPaymentMethods(nextList);
    notify(`${m.name} is now ${!m.enabled ? 'ENABLED' : 'DISABLED'} across the website.`, 'ok');
  }

  async function handleDeletePayment(m: PaymentMethodInfo) {
    if (!window.confirm(`Delete payment method "${m.name}"?`)) return;
    const nextList = paymentMethods.filter((x) => x.id !== m.id);
    setBusy(true);
    const res = await saveLivePaymentMethods(nextList);
    setBusy(false);
    if (!res.success) return notify(res.error || 'Could not delete payment method', 'err');
    setPaymentMethods(nextList);
    if (editingPaymentId === m.id) {
      setEditingPaymentId(null);
      setPaymentForm({ name: '', image: '', badgeText: '', url: '', description: '', isInstallment: false, installmentCount: 3, enabled: true });
    }
    notify(`Deleted "${m.name}".`, 'ok');
  }

  const navTabs: Array<{ id: TabKey; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'catalog', label: 'Products & Stock', icon: <Package className="w-4 h-4" />, badge: items.length },
    { id: 'taxonomy', label: 'Brands & Categories', icon: <FolderTree className="w-4 h-4" />, badge: brandsList.length + categoriesList.length },
    { id: 'payments', label: 'Payment Methods', icon: <CreditCard className="w-4 h-4" />, badge: paymentMethods.filter((m) => m.enabled).length },
    { id: 'pricing', label: 'Pricing & Bulk', icon: <Percent className="w-4 h-4" /> },
    { id: 'sections', label: 'Home Sections', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'orders', label: 'Orders', icon: <ShoppingBag className="w-4 h-4" />, badge: stats?.newLeads },
    { id: 'campaigns', label: 'Deals & Trending', icon: <Zap className="w-4 h-4" /> },
    { id: 'reviews', label: 'Reviews', icon: <Star className="w-4 h-4" />, badge: stats?.pendingReviews },
    { id: 'delivery', label: 'Delivery Fee', icon: <Truck className="w-4 h-4" /> },
  ];

  return (
    <section className="mobile-manager min-h-screen bg-[#0b0b0d] text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1440px] mx-auto space-y-6">
        {/* Top Command Header */}
        <header className="p-6 rounded-2xl bg-[#141418] border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-red-600/20 text-red-400 border border-red-500/30">
                Tyrelink Admin
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  isAuthorized
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isAuthorized ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                {isAuthorized ? 'Store Active' : 'Sign In Required'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black font-display text-white mt-2">
              Store Manager
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Manage your tyres, prices, stock, customer orders, reviews, and delivery charge.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isAuthorized ? (
              <>
              <button type="button" onClick={() => loadAll(true)} className="px-3 py-2 text-sm">Reconnect</button>
              <a
                href="/admin"
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Sign In</span>
              </a></>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setEditorOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-red-600/20 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Product</span>
                </button>
                {items.filter((p) => p.published !== false).length === 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      setBusy(true);
                      try {
                        if (items.length === 0) {
                          const seed = productsSeed as unknown as Product[];
                          const picks: Product[] = [];
                          for (const cat of ['car-tyres', 'suv-4x4', 'motorcycle', 'garage-tools', 'garage-equipment']) {
                            const match = seed.find((p) => p.category === cat);
                            if (match) picks.push({ ...match, published: true, inStock: true });
                          }
                          const five = picks.length >= 5 ? picks.slice(0, 5) : seed.slice(0, 5);
                          if (five[0]) five[0].isFlashDeal = true;
                          if (five[1]) five[1].isBestSeller = true;
                          if (five[2]) five[2].isBestSeller = true;
                          await bulkSaveProducts(five);
                        } else {
                          const picks: AdminProductItem[] = [];
                          for (const cat of ['car-tyres', 'suv-4x4', 'motorcycle', 'garage-tools', 'garage-equipment']) {
                            const match = items.find((p) => p.category === cat);
                            if (match && !picks.some((x) => x.id === match.id)) picks.push(match);
                          }
                          for (const p of items) {
                            if (picks.length >= 5) break;
                            if (!picks.some((x) => x.id === p.id)) picks.push(p);
                          }
                          await request('/v1/admin/catalog', {
                            method: 'PUT',
                            body: JSON.stringify({
                              items: picks.map((p) => ({
                                id: p.id,
                                price: Number(p.price),
                                stockCount: Math.max(1, Number(p.stockCount ?? (p.inStock ? 5 : 3))),
                                published: true,
                                manufactureDate: p.specs?.['Manufacture date'] || '',
                              })),
                            }),
                          });
                        }
                        invalidateProductCache();
                        await loadAll(false);
                        notify('5 preview products are now LIVE on the storefront!', 'ok');
                      } catch (e: any) {
                        notify(e?.message || 'Could not publish preview products', 'err');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>{items.length === 0 ? 'Load 5 Preview Products' : 'Publish 5 Preview Products'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={exportDatabaseBackup}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Backup</span>
                </button>
                <a
                  href="/?admin_mode=active"
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Edit on Website</span>
                </a>
                <button
                  type="button"
                  onClick={() => loadAll(true)}
                  disabled={busy}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  title="Refresh"
                >
                  <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="p-2 rounded-xl bg-slate-900 hover:bg-red-950/50 border border-slate-800 hover:border-red-500/40 text-slate-400 hover:text-red-300 cursor-pointer"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </header>

        {/* Status Banner */}
        {message && (
          <div
            role="status"
            className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
              message.tone === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : message.tone === 'err'
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : 'bg-slate-800/80 border-slate-700 text-slate-300'
            }`}
          >
            <span className="flex items-center gap-2">
              {message.tone === 'err' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
              {message.text}
            </span>
            <button type="button" onClick={() => setMessage(null)} className="text-slate-400 hover:text-white cursor-pointer">
              ×
            </button>
          </div>
        )}

        <label className="manager-switch">
          Manage store
          <select value={tab} onChange={e => loadTabDetails(e.target.value as TabKey)}>
            {navTabs.map(t => <option key={t.id} value={t.id}>{t.label}{t.badge ? ' (' + t.badge + ')' : ''}</option>)}
          </select>
        </label>
        <nav
          aria-label="Merchant console sections"
          onWheel={(e) => {
            if (e.deltaY !== 0) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
          className="flex items-center gap-2 overflow-x-auto pb-2.5 [scrollbar-width:thin] [scrollbar-color:#3f3f46_transparent]"
        >
          {navTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => loadTabDetails(t.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap border transition-all cursor-pointer ${
                tab === t.id
                  ? 'bg-red-600 text-white border-red-500 shadow-lg shadow-red-600/20'
                  : 'bg-[#141418] text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {typeof t.badge === 'number' && t.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-black/30 text-white">
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* TAB 1: OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl bg-[#141418] border border-slate-800">
                <p className="text-[11px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-sky-400" />
                  <span>Total Products</span>
                </p>
                <p className="text-3xl font-black text-white mt-1.5 font-mono">{stats?.publishedProducts ?? items.length}</p>
                <p className="text-xs text-slate-400 mt-1">
                  {outOfStockCount} out of stock · {flashDealCount} flash deals
                </p>
              </div>
              <div className="p-5 rounded-2xl bg-[#141418] border border-slate-800">
                <p className="text-[11px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Customer Orders</span>
                </p>
                <p className="text-3xl font-black text-white mt-1.5 font-mono">{stats?.totalLeads ?? leads.length}</p>
                <p className="text-xs text-emerald-400 mt-1">
                  {stats?.newLeads ?? 0} new · {stats?.dispatchedLeads ?? 0} dispatched · {stats?.deliveredLeads ?? 0} delivered
                </p>
              </div>
              <div className="p-5 rounded-2xl bg-[#141418] border border-slate-800">
                <p className="text-[11px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
                  <Banknote className="w-3.5 h-3.5 text-red-400" />
                  <span>Order Value</span>
                </p>
                <p className="text-3xl font-black text-red-400 mt-1.5 font-mono">
                  Rs. {(stats?.leadsPipelineLkr ?? 0).toLocaleString()}
                </p>
                <p className="text-xs text-slate-400 mt-1">Active orders total</p>
              </div>
              <div className="p-5 rounded-2xl bg-[#141418] border border-slate-800">
                <p className="text-[11px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-amber-400" />
                  <span>Delivery Charge</span>
                </p>
                <p className="text-3xl font-black text-white mt-1.5 font-mono">
                  Rs. {(stats?.flatDeliveryFee ?? flatRate.fee).toLocaleString()}
                </p>
                <p className="text-xs text-amber-400 mt-1">
                  Flat islandwide fee · {stats?.pendingReviews ?? 0} pending reviews
                </p>
              </div>
            </div>

            {/* Quick Store Actions */}
            <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-4">
              <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-red-400" />
                <span>Quick Actions</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setEditorOpen(true);
                  }}
                  className="p-4 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-red-500/40 text-left flex items-center gap-3.5 transition-all cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-red-600/20 text-red-400 flex items-center justify-center shrink-0">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-white text-sm">Add New Product</p>
                    <p className="text-xs text-slate-400">Add a tyre, wheel or garage tool</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => loadTabDetails('catalog')}
                  className="p-4 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-sky-500/40 text-left flex items-center gap-3.5 transition-all cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                    <Package className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-white text-sm">Update Prices &amp; Stock</p>
                    <p className="text-xs text-slate-400">Edit prices, stock and DOT dates</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => loadTabDetails('orders')}
                  className="p-4 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-emerald-500/40 text-left flex items-center gap-3.5 transition-all cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-white text-sm">Check Customer Orders</p>
                    <p className="text-xs text-slate-400">View and update order status</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => loadTabDetails('delivery')}
                  className="p-4 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-amber-500/40 text-left flex items-center gap-3.5 transition-all cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                    <Truck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-white text-sm">Change Delivery Fee</p>
                    <p className="text-xs text-slate-400">Currently Rs. {flatRate.fee.toLocaleString()} islandwide</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => loadTabDetails('campaigns')}
                  className="p-4 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-amber-500/40 text-left flex items-center gap-3.5 transition-all cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-white text-sm">Flash Deals &amp; Trending</p>
                    <p className="text-xs text-slate-400">Choose products to highlight</p>
                  </div>
                </button>

                <a
                  href="/?admin_mode=active"
                  className="p-4 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-emerald-500/40 text-left flex items-center gap-3.5 transition-all"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                    <ExternalLink className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-white text-sm">Edit on Website</p>
                    <p className="text-xs text-slate-400">Open storefront with edit buttons</p>
                  </div>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: CATALOG & STOCK */}
        {tab === 'catalog' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#141418] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search title, brand, size, SKU..."
                    className="w-full h-9 pl-9 pr-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                >
                  <option value="all">All Categories</option>
                  <option value="car-tyres">Car Tyres</option>
                  <option value="suv-4x4">SUV &amp; 4x4</option>
                  <option value="motorcycle">Motorcycle</option>
                  <option value="commercial">Commercial</option>
                  <option value="wheels">Wheels &amp; Valves</option>
                  <option value="garage-tools">Garage Tools</option>
                  <option value="garage-equipment">Workshop Equipment</option>
                </select>
                <select
                  aria-label="Stock alert filter"
                  value={stockFilter}
                  onChange={(e) => setStockFilter(e.target.value as any)}
                  className="h-9 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                >
                  <option value="all">All Stock Levels</option>
                  <option value="low">Low Stock (≤ 3)</option>
                  <option value="out">Out of Stock</option>
                  <option value="unpublished">Hidden / Drafts</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy || selectedIds.length === 0}
                  onClick={saveCatalogEdits}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Selected ({selectedIds.length})</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#141418] border border-slate-800 overflow-x-auto">
              <table className="stock-list w-full text-left text-xs border-collapse">
                <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="p-3">Sel</th>
                    <th className="p-3">
                      <span className="inline-flex items-center gap-1"><Package className="w-3.5 h-3.5 text-sky-400" /> Product</span>
                    </th>
                    <th className="p-3">
                      <span className="inline-flex items-center gap-1"><Banknote className="w-3.5 h-3.5 text-emerald-400" /> Price (Rs.)</span>
                    </th>
                    <th className="p-3">
                      <span className="inline-flex items-center gap-1"><Boxes className="w-3.5 h-3.5 text-amber-400" /> Stock</span>
                    </th>
                    <th className="p-3">
                      <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-cyan-400" /> Batch / DOT</span>
                    </th>
                    <th className="p-3">
                      <span className="inline-flex items-center gap-1"><Eye className="w-3.5 h-3.5 text-emerald-400" /> Live</span>
                    </th>
                    <th className="p-3 text-right">
                      <span className="inline-flex items-center gap-1 justify-end"><SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" /> Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredItems.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-900/50">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id)
                            )
                          }
                        />
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={p.featuredImage}
                            alt={p.title}
                            className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 shrink-0"
                          />
                          <div>
                            <p className="font-bold text-white">{p.title}</p>
                            <p className="text-[11px] text-slate-400">
                              {p.brand} · {p.size || p.category}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <input
                          type="number"
                          min="0"
                          value={p.price}
                          onChange={(e) => editCatalogCell(p.id, 'price', Number(e.target.value))}
                          className="w-28 h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-800 text-red-400 font-mono font-bold"
                        />
                      </td>
                      <td className="p-3">
                        <input
                          type="number"
                          min="0"
                          value={p.stockCount ?? 0}
                          onChange={(e) => editCatalogCell(p.id, 'stockCount', Number(e.target.value))}
                          className="w-20 h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                        />
                      </td>
                      <td className="p-3">
                        <input
                          type="text"
                          maxLength={80}
                          placeholder="DOT / Batch"
                          value={p.specs?.['Manufacture date'] || ''}
                          onChange={(e) =>
                            editCatalogCell(p.id, 'specs', {
                              ...(p.specs || {}),
                              'Manufacture date': e.target.value,
                            })
                          }
                          className="w-36 h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200"
                        />
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={async () => {
                            const nextPub = p.published === false;
                            editCatalogCell(p.id, 'published', nextPub);
                            try {
                              await request('/v1/admin/catalog', {
                                method: 'PUT',
                                body: JSON.stringify({
                                  items: [{
                                    id: p.id,
                                    price: Number(p.price),
                                    stockCount: Number(p.stockCount ?? (p.inStock ? 5 : 0)),
                                    published: nextPub,
                                    manufactureDate: p.specs?.['Manufacture date'] || '',
                                  }],
                                }),
                              });
                              setSelectedIds((prev) => prev.filter((id) => id !== p.id));
                              invalidateProductCache();
                              notify(`${p.title}: ${nextPub ? 'Now LIVE' : 'Hidden from store'}`, 'ok');
                            } catch (e: any) {
                              editCatalogCell(p.id, 'published', !nextPub);
                              notify(e?.message || 'Failed updating live status', 'err');
                            }
                          }}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors ${
                            p.published !== false
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border border-slate-700 hover:bg-slate-700 hover:text-white'
                          }`}
                        >
                          {p.published !== false ? 'LIVE' : 'HIDDEN'}
                        </button>
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(p);
                              setEditorOpen(true);
                            }}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                            title="Full edit"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewItem(p)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                            title="Quick preview"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: ORDERS CRM */}
        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-[#141418] border border-slate-800">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Unique Customers</p>
                <p className="text-xl font-black text-white mt-1">{uniqueCustomerCount}</p>
                <p className="text-[11px] text-emerald-400 mt-0.5">{repeatCustomerCount} repeat buyers</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#141418] border border-slate-800">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Matching Orders</p>
                <p className="text-xl font-black text-white mt-1">{filteredLeads.length}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">of {leads.length} total leads</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#141418] border border-slate-800">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Filtered Order Value</p>
                <p className="text-xl font-black text-red-400 mt-1">Rs. {filteredRevenue.toLocaleString('en-US')}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Avg Rs. {avgOrderValue.toLocaleString('en-US')}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#141418] border border-slate-800 flex flex-col justify-between">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Customer Filter</p>
                <button
                  type="button"
                  onClick={() => setRepeatBuyersOnly((v) => !v)}
                  className={`mt-2 px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer text-left ${
                    repeatBuyersOnly
                      ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                >
                  {repeatBuyersOnly ? '✓ Repeat Buyers Only' : 'Show Repeat Buyers Only'}
                </button>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#141418] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(['all', ...LEAD_STATUSES] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setLeadFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase cursor-pointer border ${
                      leadFilter === st
                        ? 'bg-red-600 text-white border-red-500'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={leadDateFilter}
                  onChange={(e) => setLeadDateFilter(e.target.value as any)}
                  className="h-9 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                >
                  <option value="all">All Dates</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                </select>
                <select
                  value={leadPaymentFilter}
                  onChange={(e) => setLeadPaymentFilter(e.target.value)}
                  className="h-9 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                >
                  <option value="all">All Payments</option>
                  {paymentMethodsInLeads.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={leadSearch}
                  onChange={(e) => setLeadSearch(e.target.value)}
                  placeholder="Search name, phone, town..."
                  className="h-9 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => setLeadsModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer"
                >
                  Open Full Modal / CSV
                </button>
              </div>
            </div>

            {filteredLeads.length === 0 ? (
              <div className="p-12 rounded-2xl bg-[#141418] border border-slate-800 text-center text-xs text-slate-400">
                No matching order leads recorded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredLeads.map((lead) => {
                  const cleanPhone = (lead.phone1 || '').replace(/\D/g, '');
                  const waNumber = cleanPhone.startsWith('0')
                    ? '94' + cleanPhone.slice(1)
                    : cleanPhone.startsWith('94')
                    ? cleanPhone
                    : '94' + cleanPhone;
                  return (
                    <div
                      key={lead.id}
                      className="p-4 rounded-2xl bg-[#141418] border border-slate-800 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-bold text-red-400">#{lead.orderRef || lead.id}</span>
                          <span className="font-bold text-white">{lead.customerName}</span>
                          <span className="text-slate-400">{lead.phone1}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={lead.status || 'new'}
                            onChange={async (e) => {
                              const next = e.target.value;
                              const res = await updateOrderLead(lead.id, next, notesDraft[lead.id] ?? lead.adminNotes ?? '');
                              if (res.success) {
                                setLeads((prev) => prev.map((x) => (x.id === lead.id ? { ...x, status: next } : x)));
                                notify(`Order #${lead.orderRef} updated to ${next}`, 'ok');
                              }
                            }}
                            className="h-8 px-2 rounded-lg bg-slate-950 border border-slate-700 font-bold text-white"
                          >
                            {LEAD_STATUSES.map((s) => (
                              <option key={s} value={s}>{s.toUpperCase()}</option>
                            ))}
                          </select>
                          <span className="font-mono font-black text-white">Rs. {(lead.grandTotal || 0).toLocaleString()}</span>
                        </div>
                      </div>
                      <p className="text-slate-400">{lead.address}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={notesDraft[lead.id] ?? lead.adminNotes ?? ''}
                          onChange={(e) => setNotesDraft((p) => ({ ...p, [lead.id]: e.target.value }))}
                          placeholder="Internal note..."
                          className="flex-1 min-w-[200px] h-8 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await updateOrderLead(lead.id, lead.status || 'new', notesDraft[lead.id] || '');
                            if (res.success) notify('Order note saved.', 'ok');
                          }}
                          className="h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 font-bold cursor-pointer"
                        >
                          Save Note
                        </button>
                        {lead.phone1 && (
                          <a
                            href={`https://wa.me/${waNumber}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-8 px-3 rounded-lg bg-[#25D366] text-white font-bold inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm('Delete lead?')) return;
                            const res = await deleteOrderLead(lead.id);
                            if (res.success) setLeads((prev) => prev.filter((x) => x.id !== lead.id));
                          }}
                          className="h-8 px-2.5 rounded-lg bg-red-500/15 text-red-300 border border-red-500/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: CAMPAIGNS (FLASH DEALS & TRENDING) */}
        {tab === 'campaigns' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-400" />
                  <span>Flash Sale Schedule</span>
                </h2>
                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={campaigns.flashSale?.isActive}
                    onChange={(e) =>
                      setCampaigns((c) => ({
                        ...c,
                        flashSale: { ...c.flashSale, isActive: e.target.checked },
                      }))
                    }
                  />
                  <span>Active</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400 font-bold">Start Time</span>
                  <input
                    type="datetime-local"
                    value={(campaigns.flashSale?.startTime || '').slice(0, 16)}
                    onChange={(e) =>
                      setCampaigns((c) => ({
                        ...c,
                        flashSale: { ...c.flashSale, startTime: new Date(e.target.value).toISOString() },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400 font-bold">End Time</span>
                  <input
                    type="datetime-local"
                    value={(campaigns.flashSale?.endTime || '').slice(0, 16)}
                    onChange={(e) =>
                      setCampaigns((c) => ({
                        ...c,
                        flashSale: { ...c.flashSale, endTime: new Date(e.target.value).toISOString() },
                      }))
                    }
                    className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                </label>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-800 border border-slate-800 rounded-xl bg-slate-950">
                {items.map((p) => {
                  const checked = campaigns.flashSale?.productIds?.includes(p.id);
                  return (
                    <label key={p.id} className="flex items-center justify-between p-2.5 text-xs cursor-pointer hover:bg-slate-900">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const ids = campaigns.flashSale?.productIds || [];
                            const next = e.target.checked ? [...ids, p.id] : ids.filter((x) => x !== p.id);
                            setCampaigns((c) => ({ ...c, flashSale: { ...c.flashSale, productIds: next } }));
                          }}
                        />
                        <span className="font-semibold text-white">{p.title}</span>
                      </span>
                      <span className="font-mono text-red-400">Rs. {p.price.toLocaleString()}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Flame className="w-4 h-4 text-red-400" />
                  <span>Trending &amp; Best Sellers</span>
                </h2>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveCampaigns}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save All Campaigns</span>
                </button>
              </div>
              <div className="max-h-88 overflow-y-auto divide-y divide-slate-800 border border-slate-800 rounded-xl bg-slate-950">
                {items.map((p) => {
                  const checked = campaigns.trending?.productIds?.includes(p.id);
                  return (
                    <label key={p.id} className="flex items-center justify-between p-2.5 text-xs cursor-pointer hover:bg-slate-900">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const ids = campaigns.trending?.productIds || [];
                            const next = e.target.checked ? [...ids, p.id] : ids.filter((x) => x !== p.id);
                            setCampaigns((c) => ({ ...c, trending: { ...c.trending, productIds: next } }));
                          }}
                        />
                        <span className="font-semibold text-white">{p.title}</span>
                      </span>
                      <span className="font-mono text-red-400">Rs. {p.price.toLocaleString()}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: REVIEWS MODERATION */}
        {tab === 'reviews' && (
          <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-4">
            <h2 className="text-base font-black text-white">Customer Review Moderation</h2>
            {reviews.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No customer reviews submitted yet.</p>
            ) : (
              <div className="space-y-3">
                {reviews.map((r) => (
                  <article key={r.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row justify-between gap-4 text-xs">
                    <div className="space-y-1">
                      <p className="font-bold text-white">
                        {r.name} · <span className="text-amber-400">{r.rating}/5</span> ·{' '}
                        <span className="uppercase text-slate-400">{r.status}</span>
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">Product: {r.productId}</p>
                      <p className="text-slate-300 mt-1">{r.text}</p>
                      {r.photoDataUrl && <img src={r.photoDataUrl} alt="Review upload" className="w-24 h-24 object-cover rounded-lg mt-2 border border-slate-700" />}
                    </div>
                    <div className="flex sm:flex-col gap-1.5 shrink-0">
                      {(['approved', 'rejected', 'pending'] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          disabled={busy || r.status === status}
                          onClick={() => handleReviewModerate(r.id, status)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold capitalize cursor-pointer"
                        >
                          {status}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReviewDelete(r.id)}
                        className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 text-xs font-bold cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: BRANDS & CATEGORIES MANAGER */}
        {tab === 'taxonomy' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Brands Manager */}
            <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-5 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-black text-white flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-400" />
                    <span>Brands ({brandsList.length})</span>
                  </h2>
                  <p className="text-slate-400 mt-0.5">
                    Add or edit tyre &amp; tool brands and their logos shown across the store.
                  </p>
                </div>
                {editingBrandId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBrandId(null);
                      setBrandForm({ name: '', image: '', description: '' });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 font-bold cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveBrandForm} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <label className="block space-y-1">
                  <span className="font-bold text-slate-300">Brand Name *</span>
                  <input
                    required
                    type="text"
                    value={brandForm.name}
                    onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })}
                    placeholder="e.g. Michelin, CEAT, Dunlop"
                    className="w-full h-10 px-3 rounded-lg bg-slate-900 border border-slate-800 text-white"
                  />
                </label>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-300 flex items-center gap-1.5 flex-wrap">
                      <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                      <span>Brand Logo Image *</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">2:1 Wide (320×160)</span>
                    </span>
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>{uploadingTaxImg === 'brand' ? 'Compressing...' : 'Upload Logo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploadingTaxImg('brand');
                          try {
                            const res = await compressProductImageFile(file, {
                              targetWidth: 320,
                              targetHeight: 160,
                              minAspectRatio: 1.25,
                              maxAspectRatio: 4.5,
                              aspectLabel: '2:1 Wide Logo (e.g. 320×160)',
                              maxBytes: 40 * 1024,
                            });
                            setBrandForm((prev) => ({ ...prev, image: res.dataUrl }));
                          } catch (err: any) {
                            notify(err?.message || 'Could not process image file.', 'err');
                          } finally {
                            setUploadingTaxImg(null);
                          }
                        }}
                      />
                    </label>
                  </div>
                  <input
                    required
                    type="text"
                    value={brandForm.image}
                    onChange={(e) => setBrandForm({ ...brandForm, image: e.target.value })}
                    placeholder="/images/brands/michelin.webp or upload a logo"
                    className="w-full h-10 px-3 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                  />
                </div>
                {brandForm.image && (
                  <div className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <img src={brandForm.image} alt="Brand preview" className="taxonomy-preview-logo" />
                    <span className="text-slate-400">Logo Preview</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingBrandId ? 'Update Brand' : 'Add Brand'}</span>
                </button>
              </form>

              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {brandsList.map((b) => (
                  <div key={b.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={b.image} alt={b.name} className="taxonomy-preview-logo" />
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{b.name}</p>
                        <p className="text-[11px] text-slate-500 truncate">{b.id}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBrandId(b.id);
                          setBrandForm({ name: b.name, image: b.image, description: b.description || '' });
                        }}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                        title="Edit Brand"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBrand(b)}
                        className="p-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 cursor-pointer"
                        title="Delete Brand"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Categories Manager */}
            <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-5 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-black text-white flex items-center gap-2">
                    <FolderTree className="w-4 h-4 text-purple-400" />
                    <span>Categories ({categoriesList.length})</span>
                  </h2>
                  <p className="text-slate-400 mt-0.5">
                    Manage storefront categories, Sinhala titles and category photos.
                  </p>
                </div>
                {editingCatId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCatId(null);
                      setCatForm({ name: '', sinhalaName: '', image: '', description: '' });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 font-bold cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveCategoryForm} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-bold text-slate-300">Category Name (English) *</span>
                    <input
                      required
                      type="text"
                      value={catForm.name}
                      onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                      placeholder="e.g. Car Tyres"
                      className="w-full h-10 px-3 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-bold text-slate-300">Sinhala Name</span>
                    <input
                      type="text"
                      value={catForm.sinhalaName}
                      onChange={(e) => setCatForm({ ...catForm, sinhalaName: e.target.value })}
                      placeholder="e.g. Car Tyres"
                      className="w-full h-10 px-3 rounded-lg bg-slate-900 border border-slate-800 text-white"
                    />
                  </label>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-300 flex items-center gap-1.5 flex-wrap">
                      <ImageIcon className="w-3.5 h-3.5 text-purple-400" />
                      <span>Category Image *</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/30">2:1 Wide (320×160)</span>
                    </span>
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>{uploadingTaxImg === 'category' ? 'Compressing...' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploadingTaxImg('category');
                          try {
                            const res = await compressProductImageFile(file, {
                              fit: 'cover',
                              targetWidth: 320,
                              targetHeight: 160,
                              minAspectRatio: 1.25,
                              maxAspectRatio: 4.5,
                              aspectLabel: '2:1 Wide (e.g. 320×160)',
                              maxBytes: 40 * 1024,
                            });
                            setCatForm((prev) => ({ ...prev, image: res.dataUrl }));
                          } catch (err: any) {
                            notify(err?.message || 'Could not process image file.', 'err');
                          } finally {
                            setUploadingTaxImg(null);
                          }
                        }}
                      />
                    </label>
                  </div>
                  <input
                    required
                    type="text"
                    value={catForm.image}
                    onChange={(e) => setCatForm({ ...catForm, image: e.target.value })}
                    placeholder="/images/categories/car-tyres.webp or upload a photo"
                    className="w-full h-10 px-3 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                  />
                </div>
                <label className="block space-y-1">
                  <span className="font-bold text-slate-300">Short Description</span>
                  <input
                    type="text"
                    value={catForm.description}
                    onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                    placeholder="Everyday passenger-car tyres..."
                    className="w-full h-10 px-3 rounded-lg bg-slate-900 border border-slate-800 text-white"
                  />
                </label>
                {catForm.image && (
                  <div className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <img src={catForm.image} alt="Category preview" className="taxonomy-preview-photo" />
                    <span className="text-slate-400">Image Preview</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingCatId ? 'Update Category' : 'Add Category'}</span>
                </button>
              </form>

              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {categoriesList.map((c) => (
                  <div key={c.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={c.image || '/hero-tyre.png'} alt={c.name} className="taxonomy-preview-photo" />
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{c.name}</p>
                        <p className="text-[11px] text-slate-400 truncate font-sinhala">{c.sinhalaName}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(c.id);
                          setCatForm({
                            name: c.name,
                            sinhalaName: c.sinhalaName || '',
                            image: c.image || '',
                            description: c.description || '',
                          });
                        }}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                        title="Edit Category"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(c)}
                        className="p-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 cursor-pointer"
                        title="Delete Category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB: PAYMENT METHODS */}
        {tab === 'payments' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <form onSubmit={handleSavePaymentForm} className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-black text-white flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-red-400" />
                    <span>{editingPaymentId ? 'Edit Payment Method' : 'Add Payment Method'}</span>
                  </h2>
                  <p className="text-slate-400 mt-0.5">
                    Enable or disable Koko, PayZy, Cash on Delivery or add new payment methods across the entire store.
                  </p>
                </div>
                {editingPaymentId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPaymentId(null);
                      setPaymentForm({ name: '', image: '', badgeText: '', url: '', description: '', isInstallment: false, installmentCount: 3, enabled: true });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-slate-300">Payment Name *</span>
                  <input
                    required
                    type="text"
                    value={paymentForm.name}
                    onChange={(e) => setPaymentForm({ ...paymentForm, name: e.target.value })}
                    placeholder="e.g. Koko Pay, Bank Transfer"
                    className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-300">Badge Label (Optional)</span>
                  <input
                    type="text"
                    value={paymentForm.badgeText}
                    onChange={(e) => setPaymentForm({ ...paymentForm, badgeText: e.target.value })}
                    placeholder="e.g. 0% INTEREST"
                    className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                  />
                </label>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-300 flex items-center gap-1.5 flex-wrap">
                    <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                    <span>Logo / Icon Image (Optional)</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">5:2 Badge (250×100)</span>
                  </span>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>{uploadingTaxImg === 'payment' ? 'Compressing...' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setUploadingTaxImg('payment');
                        try {
                          const res = await compressProductImageFile(file, {
                            targetWidth: 250,
                            targetHeight: 100,
                            minAspectRatio: 1.35,
                            maxAspectRatio: 4.5,
                            aspectLabel: '5:2 Horizontal Badge (e.g. 250×100)',
                            maxBytes: 30 * 1024,
                          });
                          setPaymentForm((prev) => ({ ...prev, image: res.dataUrl }));
                        } catch (err: any) {
                          notify(err?.message || 'Could not process image file.', 'err');
                        } finally {
                          setUploadingTaxImg(null);
                        }
                      }}
                    />
                  </label>
                </div>
                <input
                  type="text"
                  value={paymentForm.image}
                  onChange={(e) => setPaymentForm({ ...paymentForm, image: e.target.value })}
                  placeholder="/images/payments/koko-logo.png or upload photo"
                  className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 p-3 rounded-xl bg-slate-950 border border-slate-800">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paymentForm.enabled}
                    onChange={(e) => setPaymentForm({ ...paymentForm, enabled: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-500"
                  />
                  <span className="font-bold text-emerald-400">Show to Customers</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paymentForm.isInstallment}
                    onChange={(e) => setPaymentForm({ ...paymentForm, isInstallment: e.target.checked })}
                    className="w-4 h-4 rounded text-amber-500"
                  />
                  <span className="font-bold text-amber-300">Instalment Plan (BNPL)</span>
                </label>
                {paymentForm.isInstallment && (
                  <label className="flex items-center gap-2">
                    <span className="text-slate-400 font-bold">Months:</span>
                    <input
                      type="number"
                      min="2"
                      max="24"
                      value={paymentForm.installmentCount}
                      onChange={(e) => setPaymentForm({ ...paymentForm, installmentCount: Number(e.target.value) })}
                      className="w-16 h-8 px-2 rounded bg-slate-900 border border-slate-700 text-white font-mono"
                    />
                  </label>
                )}
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-slate-300">Description (Shown at Checkout)</span>
                <input
                  type="text"
                  value={paymentForm.description}
                  onChange={(e) => setPaymentForm({ ...paymentForm, description: e.target.value })}
                  placeholder="e.g. Pay in 3 interest-free instalments"
                  className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>

              {paymentForm.image && (
                <div className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <img src={paymentForm.image} alt="Payment preview" className="h-8 max-w-[90px] object-contain rounded bg-white p-1" />
                  <span className="text-slate-400">Logo Preview</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{editingPaymentId ? 'Update Payment Method' : 'Add Payment Method'}</span>
              </button>
            </form>

            <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-4">
              <div>
                <h2 className="text-base font-black text-white">Active &amp; Disabled Payment Methods ({paymentMethods.length})</h2>
                <p className="text-slate-400 mt-0.5">
                  Toggle ON/OFF to immediately show or hide Koko, PayZy, or other methods across product pages, product editor, footer, and checkout.
                </p>
              </div>
              <div className="space-y-2.5">
                {paymentMethods.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                      m.enabled ? 'bg-slate-950 border-slate-800' : 'bg-slate-950/40 border-slate-800/50 opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {m.image ? (
                        <img src={m.image} alt={m.name} className="w-14 h-9 object-contain rounded-lg bg-white p-1 shrink-0" />
                      ) : (
                        <div className="w-14 h-9 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                          <CreditCard className="w-4 h-4 text-slate-400" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate flex items-center gap-2">
                          <span>{m.name}</span>
                          {m.badgeText && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-normal">
                              {m.badgeText}
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {m.isInstallment ? `Instalment (${m.installmentCount || 3}x)` : 'Standard payment'} · {m.description || m.id}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTogglePaymentEnabled(m)}
                        className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                          m.enabled
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {m.enabled ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPaymentId(m.id);
                          setPaymentForm({
                            name: m.name,
                            image: m.image || '',
                            badgeText: m.badgeText || '',
                            url: m.url || '',
                            description: m.description || '',
                            isInstallment: m.isInstallment,
                            installmentCount: m.installmentCount || 3,
                            enabled: m.enabled,
                          });
                        }}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePayment(m)}
                        className="p-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB: PRICING & BULK UPDATES */}
        {tab === 'pricing' && (() => {
          const matchedBulkProducts = items.filter((p) => {
            if (bulkScope === 'brand') return !bulkTarget || (p.brand || '').toLowerCase() === bulkTarget.toLowerCase();
            if (bulkScope === 'category') return !bulkTarget || p.category === bulkTarget;
            return true;
          });

          const calcAdjustedPrice = (base: number) => {
            const raw = base * (1 + bulkPercent / 100);
            if (bulkRound100) return Math.max(100, Math.round(raw / 100) * 100);
            return Math.max(1, Math.round(raw));
          };

          const handleSavePricingMode = async (next: StorePricingConfig) => {
            setPricingConfig(next);
            const res = await saveLivePricingConfig(next);
            if (res.success) notify('Store pricing & WhatsApp checkout guard updated!', 'ok');
            else notify(res.error || 'Could not save pricing config.', 'err');
          };

          const handleApplyBulkPercent = async () => {
            if (!bulkPercent || matchedBulkProducts.length === 0) return;
            if (!window.confirm(`Apply ${bulkPercent > 0 ? '+' : ''}${bulkPercent}% to ${matchedBulkProducts.length} products?`)) return;
            setApplyingBulk(true);
            const updated = matchedBulkProducts.map((p) => ({
              ...p,
              price: calcAdjustedPrice(p.price),
              originalPrice: p.originalPrice ? calcAdjustedPrice(p.originalPrice) : undefined,
            }));
            await bulkSaveProducts(updated);
            setApplyingBulk(false);
            await loadAll();
            notify(`Updated prices for ${updated.length} products!`, 'ok');
          };

          const handleDownloadCsv = () => {
            const header = 'id,sku,title,brand,category,price,originalPrice,inStock';
            const rows = items.map((p) =>
              [
                p.id,
                (p.sku || '').replace(/,/g, ' '),
                `"${(p.title || '').replace(/"/g, '""')}"`,
                `"${(p.brand || '').replace(/"/g, '""')}"`,
                p.category,
                p.price,
                p.originalPrice || '',
                p.inStock ? 'true' : 'false',
              ].join(',')
            );
            const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `tyrelink-price-sheet-${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(url);
          };

          const handleCsvFileChange = async (file: File | undefined) => {
            if (!file) return;
            const text = await file.text();
            const lines = text.split(/\r?\n/).filter((l) => l.trim());
            if (lines.length < 2) {
              notify('CSV file is empty or missing rows.', 'err');
              return;
            }
            const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ''));
            const idIdx = headers.indexOf('id');
            const skuIdx = headers.indexOf('sku');
            const priceIdx = headers.indexOf('price');
            const origIdx = headers.indexOf('originalprice');
            if (priceIdx === -1 || (idIdx === -1 && skuIdx === -1)) {
              notify('CSV must include "price" and either "sku" or "id" columns.', 'err');
              return;
            }
            const parsed: Array<{ product: AdminProductItem; newPrice: number; newOriginalPrice?: number }> = [];
            for (let i = 1; i < lines.length; i++) {
              const cols = lines[i].match(/(".*?"|[^",]+)(?=\s*,|\s*$)/g)?.map((c) => c.trim().replace(/^"|"$/g, '')) || lines[i].split(',').map((c) => c.trim());
              const rowId = idIdx >= 0 ? cols[idIdx] : '';
              const rowSku = skuIdx >= 0 ? cols[skuIdx] : '';
              const newPrice = Number((cols[priceIdx] || '').replace(/[^\d.]/g, ''));
              if (!newPrice || newPrice <= 0) continue;
              const match = items.find(
                (p) => (rowId && p.id === rowId) || (rowSku && (p.sku || '').toLowerCase() === rowSku.toLowerCase())
              );
              if (!match) continue;
              const origRaw = origIdx >= 0 ? Number((cols[origIdx] || '').replace(/[^\d.]/g, '')) : 0;
              parsed.push({
                product: match,
                newPrice: Math.round(newPrice),
                newOriginalPrice: origRaw > newPrice ? Math.round(origRaw) : match.originalPrice,
              });
            }
            setCsvUpdates(parsed);
            notify(parsed.length ? `Matched ${parsed.length} products from CSV. Review and click Apply.` : 'No matching SKU or ID found in CSV.', parsed.length ? 'ok' : 'err');
          };

          const handleApplyCsvUpdates = async () => {
            if (!csvUpdates.length) return;
            setApplyingBulk(true);
            await bulkSaveProducts(
              csvUpdates.map((u) => ({
                ...u.product,
                price: u.newPrice,
                originalPrice: u.newOriginalPrice,
              }))
            );
            setApplyingBulk(false);
            setCsvUpdates([]);
            await loadAll();
            notify(`Updated ${csvUpdates.length} products from CSV!`, 'ok');
          };

          return (
            <div className="space-y-6 text-xs">
              {/* 1. Store Price Display Mode & Checkout WhatsApp Guard */}
              <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-5">
                <div>
                  <h2 className="text-base font-black text-white flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-emerald-400" />
                    <span>Price Display Mode &amp; WhatsApp Checkout Guard</span>
                  </h2>
                  <p className="text-slate-400 mt-1">
                    Control how prices appear during market fluctuations and require customers to confirm today&apos;s price via WhatsApp before ordering.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {(
                    [
                      ['off', 'Exact Price (Normal)', 'Shows exact Rs. price & standard Order Now / Cart buttons.'],
                      ['indicative', 'Indicative Price (~Rs.)', 'Shows "~Rs. 54,500" with "Confirm exact price via WhatsApp".'],
                      ['hidden', 'WhatsApp for Best Price', 'Hides price on product page & directs all orders to WhatsApp.'],
                    ] as const
                  ).map(([mode, title, desc]) => {
                    const active = pricingConfig.priceOnRequestMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => handleSavePricingMode({ ...pricingConfig, priceOnRequestMode: mode })}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-500 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <p className="font-black text-sm">{title}</p>
                        <p className="text-[11px] text-slate-400 mt-1">{desc}</p>
                      </button>
                    );
                  })}
                </div>

                <label className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                  <div>
                    <p className="font-bold text-white text-sm">
                      Require &ldquo;Confirmed today&apos;s price &amp; stock via WhatsApp&rdquo; checkbox at Checkout
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Prevents customers from submitting orders with outdated prices without checking on WhatsApp first.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={pricingConfig.requireWhatsAppConfirmAtCheckout}
                    onChange={(e) =>
                      handleSavePricingMode({ ...pricingConfig, requireWhatsAppConfirmAtCheckout: e.target.checked })
                    }
                    className="w-5 h-5 accent-emerald-500 shrink-0"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 2. Bulk Price % Adjuster */}
                <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-4">
                  <div>
                    <h2 className="text-base font-black text-white flex items-center gap-2">
                      <Percent className="w-4 h-4 text-amber-400" />
                      <span>Bulk Price % Adjuster</span>
                    </h2>
                    <p className="text-slate-400 mt-1">
                      Increase or decrease prices across all products, a specific brand, or a category in one click.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-slate-300 font-bold">Target Group</span>
                      <select
                        value={bulkScope}
                        onChange={(e) => {
                          setBulkScope(e.target.value as 'all' | 'brand' | 'category');
                          setBulkTarget('');
                        }}
                        className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                      >
                        <option value="all">All Products ({items.length})</option>
                        <option value="brand">By Brand</option>
                        <option value="category">By Category</option>
                      </select>
                    </label>

                    {bulkScope === 'brand' && (
                      <label className="block space-y-1">
                        <span className="text-slate-300 font-bold">Select Brand</span>
                        <select
                          value={bulkTarget}
                          onChange={(e) => setBulkTarget(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                        >
                          <option value="">All Brands</option>
                          {brandsList.map((b) => (
                            <option key={b.id} value={b.name}>{b.name}</option>
                          ))}
                        </select>
                      </label>
                    )}

                    {bulkScope === 'category' && (
                      <label className="block space-y-1">
                        <span className="text-slate-300 font-bold">Select Category</span>
                        <select
                          value={bulkTarget}
                          onChange={(e) => setBulkTarget(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                        >
                          <option value="">All Categories</option>
                          {categoriesList.map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>

                  <div className="space-y-2">
                    <span className="text-slate-300 font-bold block">Percentage Change (%)</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {[-10, -5, -3, 3, 5, 10].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setBulkPercent(pct)}
                          className={`px-3 py-1.5 rounded-lg font-mono font-bold cursor-pointer border ${
                            bulkPercent === pct
                              ? 'bg-amber-500 text-slate-950 border-amber-400'
                              : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          {pct > 0 ? `+${pct}%` : `${pct}%`}
                        </button>
                      ))}
                      <input
                        type="number"
                        step="0.5"
                        value={bulkPercent}
                        onChange={(e) => setBulkPercent(Number(e.target.value))}
                        className="w-24 h-9 px-3 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono font-bold"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkRound100}
                      onChange={(e) => setBulkRound100(e.target.checked)}
                      className="accent-amber-500 w-4 h-4"
                    />
                    <span>Round adjusted prices to nearest Rs. 100</span>
                  </label>

                  <button
                    type="button"
                    disabled={applyingBulk || matchedBulkProducts.length === 0 || bulkPercent === 0}
                    onClick={handleApplyBulkPercent}
                    className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
                  >
                    {applyingBulk
                      ? 'Updating Prices...'
                      : `Apply ${bulkPercent > 0 ? '+' : ''}${bulkPercent}% to ${matchedBulkProducts.length} Products`}
                  </button>
                </div>

                {/* 3. CSV / Excel Quick Price Sheet Upload */}
                <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-4">
                  <div>
                    <h2 className="text-base font-black text-white flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-sky-400" />
                      <span>Excel / CSV Quick Price Sheet Upload</span>
                    </h2>
                    <p className="text-slate-400 mt-1">
                      Download the current price sheet, edit prices in Excel or Google Sheets, and upload the CSV to update everything in seconds.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleDownloadCsv}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-sky-400" />
                      <span>Download Price Sheet (CSV)</span>
                    </button>

                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>Upload Updated CSV</span>
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        className="hidden"
                        onChange={(e) => {
                          handleCsvFileChange(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  {csvUpdates.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                      <p className="font-bold text-emerald-400">
                        Ready to update {csvUpdates.length} product{csvUpdates.length === 1 ? '' : 's'}:
                      </p>
                      <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                        {csvUpdates.slice(0, 12).map((u) => (
                          <div key={u.product.id} className="flex items-center justify-between text-[11px] border-b border-slate-800/70 pb-1">
                            <span className="text-slate-300 truncate max-w-[60%]">{u.product.title}</span>
                            <span className="font-mono">
                              <span className="text-slate-500 line-through mr-1.5">Rs. {u.product.price.toLocaleString()}</span>
                              <span className="text-emerald-400 font-bold">Rs. {u.newPrice.toLocaleString()}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={applyingBulk}
                        onClick={handleApplyCsvUpdates}
                        className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-wider cursor-pointer"
                      >
                        {applyingBulk ? 'Applying CSV Updates...' : `Confirm & Update ${csvUpdates.length} Products`}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB: HOME SECTIONS (Accessories, Batteries, Featured Products) */}
        {tab === 'sections' && (() => {
          const handleSaveSections = async () => {
            setSavingSections(true);
            const res = await saveLiveHomeSections(homeSections);
            setSavingSections(false);
            if (res.success) notify('Homepage Accessories, Batteries & Featured sections saved!', 'ok');
            else notify(res.error || 'Could not save homepage sections.', 'err');
          };

          const uploadSectionImg = async (file: File | undefined, onDone: (dataUrl: string) => void) => {
            if (!file) return;
            try {
              const res = await compressProductImageFile(file, { maxDimension: 720, maxBytes: 70 * 1024 });
              onDone(res.dataUrl);
            } catch {
              notify('Could not compress image.', 'err');
            }
          };

          return (
            <div className="space-y-6 text-xs">
              <div className="p-5 rounded-2xl bg-[#141418] border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-black text-white">Homepage Sections Editor (Accessories · Batteries · Featured)</h2>
                  <p className="text-slate-400 mt-0.5">
                    Edit images, titles, and click-through links (product URL, category URL, or WhatsApp link) for each homepage section.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingSections}
                  onClick={handleSaveSections}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black uppercase tracking-wider cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingSections ? 'Saving...' : 'Save All Sections'}</span>
                </button>
              </div>

              {/* 1. Accessories Section */}
              <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-5">
                <h3 className="text-sm font-black text-amber-400 uppercase tracking-wider">1. Accessories Section</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="block space-y-1">
                    <span className="text-slate-400 font-bold">Title</span>
                    <input
                      type="text"
                      value={homeSections.accessories.title}
                      onChange={(e) => setHomeSections((p) => ({ ...p, accessories: { ...p.accessories, title: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-400 font-bold">Subtitle</span>
                    <input
                      type="text"
                      value={homeSections.accessories.description}
                      onChange={(e) => setHomeSections((p) => ({ ...p, accessories: { ...p.accessories, description: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-400 font-bold">Top Link Text</span>
                    <input
                      type="text"
                      value={homeSections.accessories.ctaText}
                      onChange={(e) => setHomeSections((p) => ({ ...p, accessories: { ...p.accessories, ctaText: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-400 font-bold">Top Link URL</span>
                    <input
                      type="text"
                      value={homeSections.accessories.ctaUrl}
                      onChange={(e) => setHomeSections((p) => ({ ...p, accessories: { ...p.accessories, ctaUrl: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                  </label>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center gap-4">
                  <img src={homeSections.accessories.heroImage} alt="Accessories Hero" className="w-24 h-16 object-contain rounded-lg bg-white p-1" />
                  <div className="flex-1 min-w-[220px] space-y-1">
                    <span className="text-slate-400 font-bold block">Main Left Image URL</span>
                    <input
                      type="text"
                      value={homeSections.accessories.heroImage}
                      onChange={(e) => setHomeSections((p) => ({ ...p, accessories: { ...p.accessories, heroImage: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Image</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        uploadSectionImg(e.target.files?.[0], (url) =>
                          setHomeSections((p) => ({ ...p, accessories: { ...p.accessories, heroImage: url } }))
                        );
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {homeSections.accessories.items.map((item, idx) => (
                    <div key={item.id} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                      <div className="flex items-center gap-3">
                        <img src={item.image} alt={item.name} className="w-14 h-14 object-contain rounded-lg bg-white p-1 shrink-0" />
                        <div className="flex-1 min-w-0 space-y-1">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) =>
                              setHomeSections((p) => ({
                                ...p,
                                accessories: {
                                  ...p.accessories,
                                  items: p.accessories.items.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)),
                                },
                              }))
                            }
                            placeholder="Label"
                            className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-white font-bold"
                          />
                          <label className="inline-flex items-center gap-1 text-[10px] text-amber-300 font-bold cursor-pointer">
                            <Upload className="w-3 h-3" />
                            <span>Change Photo</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                uploadSectionImg(e.target.files?.[0], (url) =>
                                  setHomeSections((p) => ({
                                    ...p,
                                    accessories: {
                                      ...p.accessories,
                                      items: p.accessories.items.map((it, i) => (i === idx ? { ...it, image: url } : it)),
                                    },
                                  }))
                                );
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={item.url}
                        onChange={(e) =>
                          setHomeSections((p) => ({
                            ...p,
                            accessories: {
                              ...p.accessories,
                              items: p.accessories.items.map((it, i) => (i === idx ? { ...it, url: e.target.value } : it)),
                            },
                          }))
                        }
                        placeholder="Click URL (/category/... or /product/... or https://wa.me/...)"
                        className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 font-mono text-[11px]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. Batteries Section */}
              <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-4">
                <h3 className="text-sm font-black text-emerald-400 uppercase tracking-wider">2. Batteries Banner Section</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="block space-y-1">
                    <span className="text-slate-400 font-bold">Title</span>
                    <input
                      type="text"
                      value={homeSections.batteries.title}
                      onChange={(e) => setHomeSections((p) => ({ ...p, batteries: { ...p.batteries, title: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-400 font-bold">Description</span>
                    <input
                      type="text"
                      value={homeSections.batteries.description}
                      onChange={(e) => setHomeSections((p) => ({ ...p, batteries: { ...p.batteries, description: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-400 font-bold">Button Text</span>
                    <input
                      type="text"
                      value={homeSections.batteries.ctaText}
                      onChange={(e) => setHomeSections((p) => ({ ...p, batteries: { ...p.batteries, ctaText: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-400 font-bold">Button Click URL</span>
                    <input
                      type="text"
                      value={homeSections.batteries.ctaUrl}
                      onChange={(e) => setHomeSections((p) => ({ ...p, batteries: { ...p.batteries, ctaUrl: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                    />
                  </label>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center gap-4">
                  <img src={homeSections.batteries.image} alt="Batteries" className="w-28 h-16 object-contain rounded-lg bg-white p-1" />
                  <input
                    type="text"
                    value={homeSections.batteries.image}
                    onChange={(e) => setHomeSections((p) => ({ ...p, batteries: { ...p.batteries, image: e.target.value } }))}
                    className="flex-1 min-w-[220px] h-9 px-3 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Image</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        uploadSectionImg(e.target.files?.[0], (url) =>
                          setHomeSections((p) => ({ ...p, batteries: { ...p.batteries, image: url } }))
                        );
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* 3. Featured Products Section */}
              <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-black text-sky-400 uppercase tracking-wider">3. Featured Products Section</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setHomeSections((p) => ({
                        ...p,
                        featured: {
                          ...p.featured,
                          items: [
                            ...p.featured.items,
                            {
                              id: `fp-${Date.now()}`,
                              name: 'New Featured Item',
                              subtitle: 'Ask for current price & availability',
                              image: '/hero-tyre.png',
                              url: '/shop',
                            },
                          ],
                        },
                      }))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Card</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {homeSections.featured.items.map((fp, idx) => (
                    <div key={fp.id} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                      <div className="flex items-start gap-3">
                        <img src={fp.image} alt={fp.name} className="w-16 h-16 object-contain rounded-lg bg-white p-1 shrink-0" />
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={fp.name}
                              onChange={(e) =>
                                setHomeSections((p) => ({
                                  ...p,
                                  featured: {
                                    ...p.featured,
                                    items: p.featured.items.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)),
                                  },
                                }))
                              }
                              className="flex-1 h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-white font-bold"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setHomeSections((p) => ({
                                  ...p,
                                  featured: {
                                    ...p.featured,
                                    items: p.featured.items.filter((_, i) => i !== idx),
                                  },
                                }))
                              }
                              className="p-1.5 rounded-lg bg-red-600/15 hover:bg-red-600/25 text-red-400 cursor-pointer"
                              title="Remove"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={fp.subtitle || ''}
                            onChange={(e) =>
                              setHomeSections((p) => ({
                                ...p,
                                featured: {
                                  ...p.featured,
                                  items: p.featured.items.map((it, i) => (i === idx ? { ...it, subtitle: e.target.value } : it)),
                                },
                              }))
                            }
                            placeholder="Subtitle"
                            className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 text-[11px]"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={fp.url}
                          onChange={(e) =>
                            setHomeSections((p) => ({
                              ...p,
                              featured: {
                                ...p.featured,
                                items: p.featured.items.map((it, i) => (i === idx ? { ...it, url: e.target.value } : it)),
                              },
                            }))
                          }
                          placeholder="Click URL (/product/... or /shop or https://wa.me/...)"
                          className="flex-1 min-w-[180px] h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 font-mono text-[11px]"
                        />
                        <label className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Photo</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              uploadSectionImg(e.target.files?.[0], (url) =>
                                setHomeSections((p) => ({
                                  ...p,
                                  featured: {
                                    ...p.featured,
                                    items: p.featured.items.map((it, i) => (i === idx ? { ...it, image: url } : it)),
                                  },
                                }))
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* TAB 6: SINGLE FLAT ISLANDWIDE DELIVERY FEE */}
        {tab === 'delivery' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleRateSubmit} className="p-6 rounded-2xl bg-[#141418] border border-slate-800 space-y-4 text-xs">
              <div>
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Truck className="w-4 h-4 text-red-400" />
                  <span>Uniform Islandwide Delivery Fee</span>
                </h2>
                <p className="text-slate-400 mt-1">
                  This single courier charge applies automatically across the entire island at Checkout and on every product page.
                </p>
              </div>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold flex items-center gap-1.5">
                  <Banknote className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Flat Delivery Fee Everywhere (Rs.)</span>
                </span>
                <input
                  required
                  type="number"
                  min="0"
                  value={rateForm.fee}
                  onChange={(e) => setRateForm({ ...rateForm, fee: Number(e.target.value) })}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-800 text-white font-mono text-base font-bold"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Estimated Islandwide Delivery Window</span>
                </span>
                <input
                  required
                  maxLength={120}
                  value={rateForm.estimate}
                  onChange={(e) => setRateForm({ ...rateForm, estimate: e.target.value })}
                  placeholder="e.g. 1–3 working days islandwide"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Save Islandwide Delivery Rate</span>
              </button>
            </form>

            <div className="p-6 rounded-2xl bg-[#141418] border border-slate-800 flex flex-col justify-center space-y-3 text-xs">
              <span className="text-[10px] font-black uppercase tracking-widest text-red-400">Active Storefront Courier Rate</span>
              <div className="p-5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <p className="text-3xl font-black font-mono text-white">Rs. {flatRate.fee.toLocaleString()}</p>
                <p className="text-slate-300 font-semibold">{flatRate.estimate}</p>
                <p className="text-slate-500">Applies uniformly to all 25 districts in Sri Lanka.</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Product Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase text-amber-400">Draft Preview</span>
              <button type="button" onClick={() => setPreviewItem(null)} className="text-slate-400 hover:text-white cursor-pointer">
                Close ×
              </button>
            </div>
            <img src={previewItem.featuredImage} alt={previewItem.title} className="w-full h-44 object-contain rounded-xl bg-white p-2" />
            <h3 className="text-lg font-black text-white">{previewItem.title}</h3>
            <p className="text-xl font-black text-red-400 font-mono">Rs. {previewItem.price.toLocaleString()}</p>
            <p className="text-slate-300">{previewItem.shortDescription}</p>
            <a href={`/product/${previewItem.slug}/`} className="inline-flex items-center gap-1 text-red-400 underline font-bold">
              Open live storefront page ↗
            </a>
          </div>
        </div>
      )}

      {/* Full Add/Edit Product Modal */}
      <ProductEditorModal
        isOpen={editorOpen}
        onClose={() => {
          setEditorOpen(false);
          setEditingProduct(null);
        }}
        productToEdit={editingProduct}
        onSaved={() => loadTabDetails('catalog')}
      />

      {/* Full Order Leads Modal */}
      <AdminLeadsModal isOpen={leadsModalOpen} onClose={() => setLeadsModalOpen(false)} />
    </section>
  );
}
