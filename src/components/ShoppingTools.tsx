import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  Heart,
  ArrowLeftRight,
  X,
  Check,
  Plus,
  RotateCcw,
  Share2,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import productsData from '../data/products.json';
import defaultCategories from '../data/categories.json';
import { fetchProducts } from '../services/productService';
import { COMPARE_KEY, RECENT_KEY, SAVED_KEY, readIds, writeIds } from '../utils/shoppingStore';
import {
  getLiveProducts,
  ADMIN_EVENT_PRODUCTS,
  getLiveBrands,
  getLiveCategories,
  subscribeBrands,
  subscribeCategories,
  getLivePaymentMethods,
  subscribePaymentMethods,
  isPaymentMethodEnabled,
} from '../utils/adminStore';
import { findBrandMeta, findCategoryMeta } from '../utils/taxonomyHelpers';
import type { BrandInfo, CategoryInfo, PaymentMethodInfo, Product } from '../types';

const money = (value: number) => `Rs. ${value.toLocaleString('en-US')}`;
const sizeParts = (product: Product) =>
  (product.specs?.Size || product.specs?.['Tyre Size'] || '')
    .match(/^(\d+)\/(\d+)\s*(?:R|-)?\s*(\d+)/i)
    ?.slice(1) || [];

export default function ShoppingTools() {
  const [products, setProducts] = useState<Product[]>(() => getLiveProducts());
  const [brandsList, setBrandsList] = useState<BrandInfo[]>(() => getLiveBrands());
  const [categoriesList, setCategoriesList] = useState<CategoryInfo[]>(
    () => getLiveCategories() || (defaultCategories as CategoryInfo[])
  );
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodInfo[]>(() =>
    getLivePaymentMethods()
  );

  const [tab, setTab] = useState<'finder' | 'compare' | 'saved' | 'recent'>('finder');
  const [saved, setSaved] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [compare, setCompare] = useState<string[]>([]);
  const [size, setSize] = useState(['', '', '']);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [differences, setDifferences] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setProducts(getLiveProducts());
    setBrandsList(getLiveBrands());
    setCategoriesList(getLiveCategories());
    setPaymentMethods(getLivePaymentMethods());

    fetchProducts().then(({ products: data }) => {
      if (active && data.length) setProducts(data);
    });

    const onProductsUpdate = (e: Event) => {
      const detail = (e as CustomEvent<Product[]>)?.detail;
      if (Array.isArray(detail)) setProducts(detail);
    };
    window.addEventListener(ADMIN_EVENT_PRODUCTS, onProductsUpdate);
    const unsubBr = subscribeBrands(setBrandsList);
    const unsubCat = subscribeCategories(setCategoriesList);
    const unsubPm = subscribePaymentMethods(setPaymentMethods);

    const sync = () => {
      setSaved(readIds(SAVED_KEY));
      setRecent(readIds(RECENT_KEY));
    };
    sync();

    if (location.hash === '#recent') setTab('recent');
    const query = new URLSearchParams(location.search);
    const requested = (query.get('compare') || '').split(',').filter(Boolean);
    const existing = readIds(COMPARE_KEY);
    const validIds = new Set((productsData as Product[]).map((p) => p.id));
    getLiveProducts().forEach((p) => validIds.add(p.id));

    const merged = (requested.length > 1
      ? requested
      : requested.length === 1
        ? [...new Set([...existing, ...requested])]
        : existing
    )
      .filter((id) => validIds.has(id))
      .slice(0, 3);

    setCompare(merged);
    if (requested.length) {
      setTab('compare');
      writeIds(COMPARE_KEY, merged);
    }

    const save = query.get('saved');
    if (save && validIds.has(save)) {
      writeIds(SAVED_KEY, [save, ...readIds(SAVED_KEY)]);
      setTab('saved');
    }

    window.addEventListener('storage', sync);
    window.addEventListener('tyrelink:shopping', sync);
    return () => {
      active = false;
      window.removeEventListener(ADMIN_EVENT_PRODUCTS, onProductsUpdate);
      unsubBr();
      unsubCat();
      unsubPm();
      window.removeEventListener('storage', sync);
      window.removeEventListener('tyrelink:shopping', sync);
    };
  }, []);

  const selected = useMemo(
    () => compare.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => !!p),
    [compare, products]
  );

  function persist(ids: string[]) {
    const clean = [...new Set(ids)].slice(0, 3);
    setCompare(clean);
    if (!writeIds(COMPARE_KEY, clean)) {
      setMessage('Browser storage is unavailable. Your shortlist works until you leave this page.');
    }
  }

  function toggleCompareProduct(product: Product) {
    if (compare.includes(product.id)) {
      persist(compare.filter((id) => id !== product.id));
      setMessage('');
      return;
    }
    if (compare.length >= 3) {
      setMessage('You can compare up to 3 products at once. Remove one slot to add another.');
      return;
    }
    persist([...compare, product.id]);
    setMessage(`${product.title} added to comparison (${compare.length + 1}/3).`);
  }

  function setSlotProduct(slotIndex: number, productId: string) {
    const next = [...compare];
    if (!productId) {
      next.splice(slotIndex, 1);
      persist(next);
      return;
    }
    const existingIdx = next.indexOf(productId);
    if (existingIdx !== -1 && existingIdx !== slotIndex) {
      next.splice(existingIdx, 1);
    }
    if (slotIndex < next.length) {
      next[slotIndex] = productId;
    } else {
      next.push(productId);
    }
    persist(next);
    setMessage('');
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchesTab =
        tab === 'saved'
          ? saved.includes(p.id)
          : tab === 'recent'
            ? recent.includes(p.id)
            : tab === 'compare'
              ? !category || p.category === category
              : sizeParts(p).length > 0 && size.every((value, i) => !value || sizeParts(p)[i] === value);
      if (!matchesTab) return false;
      if (!q) return true;
      return `${p.title} ${p.brand} ${p.specs?.Size || ''} ${p.category}`
        .toLowerCase()
        .includes(q);
    });
  }, [products, tab, saved, recent, category, size, search]);

  const displayed = useMemo(() => {
    if (tab === 'recent') {
      return [...filtered].sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id));
    }
    return filtered;
  }, [filtered, tab, recent]);

  const options = useMemo(
    () =>
      [0, 1, 2].map((index) =>
        [
          ...new Set(
            products
              .filter(
                (p) =>
                  sizeParts(p).length &&
                  size.slice(0, index).every((value, i) => !value || sizeParts(p)[i] === value)
              )
              .map((p) => sizeParts(p)[index])
          ),
        ].sort((a, b) => +a - +b)
      ),
    [products, size]
  );

  const kokoEnabled = isPaymentMethodEnabled(paymentMethods, 'koko');
  const payzyEnabled = isPaymentMethodEnabled(paymentMethods, 'payzy');
  const lowestPrice = selected.length > 1 ? Math.min(...selected.map((p) => p.price)) : null;

  const rows: { label: string; values: string[] }[] = [
    { label: 'Price', values: selected.map((p) => money(p.price)) },
    {
      label: 'Availability',
      values: selected.map((p) => (p.inStock ? 'In Stock · Ready to order' : 'Check stock with team')),
    },
    ...(kokoEnabled
      ? [
          {
            label: 'Koko · 3× Monthly',
            values: selected.map((p) =>
              money(p.kokoInstallmentAmount || Math.ceil(p.price / (p.kokoInstallmentCount || 3)))
            ),
          },
        ]
      : []),
    ...(payzyEnabled
      ? [
          {
            label: 'PayZy · 4× Monthly',
            values: selected.map((p) =>
              money(p.payzyInstallmentAmount || Math.ceil(p.price / (p.payzyInstallmentCount || 4)))
            ),
          },
        ]
      : []),
    ...[
      ...new Set(
        selected.flatMap((p) => Object.keys(p.specs || {}).filter((key) => key.toLowerCase() !== 'warranty'))
      ),
    ].map((label) => ({
      label,
      values: selected.map((p) => p.specs?.[label] || '—'),
    })),
  ].filter((row) => !differences || new Set(row.values).size > 1);

  const shareUrl =
    typeof location === 'undefined'
      ? ''
      : `${location.origin}/tools?compare=${compare.map(encodeURIComponent).join(',')}`;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 text-slate-900">
      {/* Page Header matching Tyrelink editorial style */}
      <header className="mb-8 sm:mb-10">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-50 border border-red-200/80 text-[#e31b23] text-[10px] font-black uppercase tracking-widest mb-3">
          <Sparkles className="w-3 h-3" />
          <span>Your Next Journey, Considered</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900 leading-[1.08]">
          A little clarity. <span className="text-slate-400">A better choice.</span>
        </h1>
        <p className="text-sm sm:text-base text-slate-500 mt-2.5 max-w-2xl">
          Find your exact tyre size, compare products side by side, or keep your favourites close.
        </p>
      </header>

      {/* Navigation Tabs */}
      <nav
        className="flex items-center gap-2 overflow-x-auto pb-3 mb-6 border-b border-slate-200 no-scrollbar"
        aria-label="Shopping tools"
      >
        {(
          [
            ['finder', 'Find your size'],
            ['compare', `Compare (${compare.length}/3)`],
            ['saved', `Saved (${saved.length})`],
            ['recent', `Recently viewed (${recent.length})`],
          ] as const
        ).map(([id, label]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setTab(id);
                setMessage('');
                setSearch('');
              }}
              className={`shrink-0 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          );
        })}
      </nav>

      {message && (
        <div
          role="status"
          className="mb-6 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between gap-2"
        >
          <span>{message}</span>
          <button
            type="button"
            onClick={() => setMessage('')}
            className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: TYRE SIZE FINDER */}
      {tab === 'finder' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-8 mb-10 shadow-xs">
          <div className="lg:col-span-7 space-y-5">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#e31b23] mb-1.5">
                01 / Read Your Sidewall
              </p>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Your size is your starting point.
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1.5">
                Match the numbers on your current tyre. Our team will confirm vehicle fitment before you order.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {['Width', 'Profile', 'Rim'].map((label, index) => (
                <label key={label} className="block space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {label}
                  </span>
                  <select
                    value={size[index]}
                    onChange={(e) =>
                      setSize((previous) =>
                        previous.map((value, i) => (i === index ? e.target.value : i > index ? '' : value))
                      )
                    }
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:border-[#e31b23]"
                  >
                    <option value="">Any {label.toLowerCase()}</option>
                    {options[index].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSize(['', '', ''])}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#e31b23] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset size</span>
            </button>
          </div>

          <figure className="lg:col-span-5 bg-[#f5f5f1] rounded-2xl p-5 border border-slate-200/70 text-center">
            <svg
              className="w-full max-w-[360px] mx-auto"
              viewBox="0 0 440 230"
              role="img"
              aria-label="195 is width in millimetres, 65 is aspect ratio, R means radial, 15 is rim diameter in inches"
            >
              <path d="M25 195 Q220 -50 415 195" fill="none" stroke="#20231f" strokeWidth="58" />
              <path
                d="M25 195 Q220 -50 415 195"
                fill="none"
                stroke="#555a51"
                strokeWidth="1"
                strokeDasharray="5 7"
              />
              <rect x="91" y="88" width="258" height="59" rx="8" fill="#fff" />
              <text x="220" y="128" textAnchor="middle" fill="#20231f" fontSize="31" fontWeight="800">
                195 / 65 R15
              </text>
              <path d="M135 151V185M207 151V205M300 151V185" stroke="#ed1c24" strokeWidth="2.5" />
              <text x="135" y="204" textAnchor="middle" fontSize="12" fontWeight="700" fill="#475569">
                Width · mm
              </text>
              <text x="207" y="223" textAnchor="middle" fontSize="12" fontWeight="700" fill="#475569">
                Profile · %
              </text>
              <text x="300" y="204" textAnchor="middle" fontSize="12" fontWeight="700" fill="#475569">
                Rim · inches
              </text>
            </svg>
            <figcaption className="text-[11px] text-slate-500 font-medium mt-2">
              Example: 195/65 R15 · R means radial construction
            </figcaption>
          </figure>
        </section>
      )}

      {/* TAB 2: EASY SIDE-BY-SIDE COMPARE */}
      {tab === 'compare' && (
        <section className="mb-10 space-y-6">
          {/* Header & Controls */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-[#e31b23] mb-1">
                Side-by-Side Comparison
              </p>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Compare products easily.
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Pick 2 or 3 products directly in the slots below, or click <b>+ Compare</b> on any item.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={differences}
                  onChange={(e) => setDifferences(e.target.checked)}
                  className="accent-[#e31b23] w-3.5 h-3.5"
                />
                <span>Differences only</span>
              </label>

              {selected.length > 0 && (
                <>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`My TyreLink comparison: ${shareUrl}`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => persist([])}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-700 hover:text-red-600 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear all</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* 3-Slot Visual Product Picker */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[0, 1, 2].map((slotIdx) => {
              const p = selected[slotIdx];
              const brandMeta = p ? findBrandMeta(brandsList, p.brand) : undefined;
              const catMeta = p ? findCategoryMeta(categoriesList, p.category) : undefined;
              const isBestPrice = p && lowestPrice !== null && p.price === lowestPrice;

              return (
                <div
                  key={slotIdx}
                  className={`rounded-2xl border p-4 transition-all ${
                    p
                      ? 'bg-white border-slate-200 shadow-xs'
                      : 'bg-slate-50/80 border-dashed border-slate-300 flex flex-col justify-between min-h-[170px]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Product {slotIdx + 1} {slotIdx === 2 ? '(Optional)' : ''}
                    </span>
                    {isBestPrice && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase">
                        Best Price
                      </span>
                    )}
                    {p && (
                      <button
                        type="button"
                        onClick={() => setSlotProduct(slotIdx, '')}
                        className="text-slate-400 hover:text-red-600 p-1 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                        title="Remove from slot"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {p ? (
                    <div className="flex items-center gap-3 mb-3">
                      <a
                        href={`/product/${p.slug}`}
                        className="w-20 h-20 rounded-xl bg-[#f5f5f1] border border-slate-100 p-2 flex items-center justify-center shrink-0"
                      >
                        <img
                          src={p.featuredImage}
                          alt={p.title}
                          className="w-full h-full object-contain"
                        />
                      </a>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-1">
                          {brandMeta?.image && (
                            <img
                              src={brandMeta.image}
                              alt={p.brand}
                              className="h-5 w-10 object-contain bg-white px-1 rounded border border-slate-200"
                            />
                          )}
                          {catMeta?.image && (
                            <img
                              src={catMeta.image}
                              alt={catMeta.name}
                              className="h-5 w-10 object-contain bg-slate-50 px-1 rounded border border-slate-200"
                            />
                          )}
                        </div>
                        <a
                          href={`/product/${p.slug}`}
                          className="text-xs sm:text-sm font-bold text-slate-900 hover:text-[#e31b23] line-clamp-2 leading-snug"
                        >
                          {p.title}
                        </a>
                        <p className="text-sm font-black text-[#e31b23] mt-1 font-mono">
                          {money(p.price)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-3">
                      <ArrowLeftRight className="w-6 h-6 text-slate-300 mb-1.5" />
                      <p className="text-xs font-semibold text-slate-500">
                        Select a product to compare
                      </p>
                    </div>
                  )}

                  {/* Quick Dropdown Picker inside every slot */}
                  <select
                    value={p?.id || ''}
                    onChange={(e) => setSlotProduct(slotIdx, e.target.value)}
                    aria-label={`Choose product ${slotIdx + 1}`}
                    className="w-full h-9 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/70 border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#e31b23] cursor-pointer"
                  >
                    <option value="">
                      {p ? '↻ Change this product...' : `+ Select Product ${slotIdx + 1}...`}
                    </option>
                    {products.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.brand} — {item.title} ({money(item.price)})
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>

          {/* Comparison Table */}
          {selected.length >= 2 ? (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="py-3.5 px-4 font-black text-slate-500 uppercase tracking-wider text-[10px] w-[180px]">
                        Specification
                      </th>
                      {selected.map((p) => (
                        <th key={p.id} className="py-3.5 px-4 font-extrabold text-slate-900 min-w-[180px]">
                          <a
                            href={`/product/${p.slug}`}
                            className="inline-flex items-center gap-1 hover:text-[#e31b23] transition-colors"
                          >
                            <span className="line-clamp-1">{p.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                          </a>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => (
                      <tr key={row.label} className="hover:bg-slate-50/60 transition-colors">
                        <th className="py-3 px-4 font-bold text-slate-500 text-xs bg-slate-50/40">
                          {row.label}
                        </th>
                        {row.values.map((value, i) => {
                          const isBest =
                            row.label === 'Price' &&
                            lowestPrice !== null &&
                            selected[i].price === lowestPrice;
                          return (
                            <td
                              key={selected[i].id}
                              className={`py-3 px-4 font-semibold ${
                                isBest ? 'text-emerald-700 font-black' : 'text-slate-800'
                              }`}
                            >
                              {value}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {differences && rows.length === 0 && (
                <p className="p-6 text-center text-xs font-semibold text-slate-500">
                  No differences found between these products. Uncheck "Differences only" to see all specs.
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs sm:text-sm text-slate-500 font-medium">
              {selected.length === 1
                ? 'Select at least one more product in Slot 2 above to view the side-by-side comparison.'
                : 'Choose 2 or 3 products using the dropdowns above (or click + Compare on any card below) to compare prices and specs.'}
            </div>
          )}
        </section>
      )}

      {/* PRODUCT BROWSER / LIST BELOW */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {tab === 'finder'
                ? 'Matching Tyres'
                : tab === 'saved'
                  ? 'Your Saved Collection'
                  : tab === 'recent'
                    ? 'Recently Viewed'
                    : 'Browse & Add to Comparison'}
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Showing {displayed.length} product{displayed.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {tab === 'compare' && (
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Filter by category"
                className="h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:border-[#e31b23]"
              >
                <option value="">All Categories</option>
                {categoriesList.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            )}

            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search brand, name or size..."
                className="w-full h-10 pl-8 pr-3 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#e31b23]"
              />
            </div>
          </div>
        </div>

        {!displayed.length && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-600">
              {search
                ? 'No products match your search. Try another name, brand or size.'
                : tab === 'finder'
                  ? 'No exact match in the current catalogue. Send us your size and we’ll help.'
                  : tab === 'recent'
                    ? 'Visit a product page to start your recently viewed collection.'
                    : 'Save products using the heart button to build your shortlist.'}
            </p>
            <a
              href={
                tab === 'finder'
                  ? `https://wa.me/94712500420?text=${encodeURIComponent(
                      `Hi TyreLink, can you help me find tyre size ${size.filter(Boolean).join(' / ')}?`
                    )}`
                  : '/shop'
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#e31b23] text-white text-xs font-bold"
            >
              {tab === 'finder' ? 'Ask about this size ↗' : 'Explore all products ↗'}
            </a>
          </div>
        )}

        {/* Cards Grid matching Home & Shop design */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {displayed.map((p) => {
            const brandMeta = findBrandMeta(brandsList, p.brand);
            const catMeta = findCategoryMeta(categoriesList, p.category);
            const catLabel = catMeta?.name || p.category.replace(/-/g, ' ');
            const tyreSize = p.specs?.['Tyre Size'] || p.specs?.['Size'] || p.specs?.['Rim Size'] || '';
            const isComparing = compare.includes(p.id);
            const isSaved = saved.includes(p.id);

            return (
              <article
                key={p.id}
                className={`tyrelink-product-card relative overflow-hidden w-full min-h-[168px] flex flex-row items-stretch p-3 sm:p-3.5 gap-3 group text-left rounded-2xl border transition-all duration-200 ${
                  isComparing
                    ? 'border-[#e31b23] bg-red-50/20 shadow-md ring-2 ring-[#e31b23]/15'
                    : 'border-slate-200 bg-white hover:border-[#e31b23]/70 shadow-xs hover:shadow-lg'
                }`}
              >
                <a
                  href={`/product/${p.slug}`}
                  className="product-image-stage relative w-[108px] sm:w-[118px] rounded-xl overflow-hidden border border-slate-100 flex items-center justify-center p-2 bg-[#f5f5f1] shrink-0"
                >
                  <img
                    src={p.featuredImage}
                    alt={p.title}
                    loading="lazy"
                    className="w-full h-full max-h-[112px] object-contain group-hover:scale-105 transition-transform duration-300"
                  />
                  {tyreSize && (
                    <span className="absolute bottom-1.5 left-1.5 z-10 pointer-events-none px-1.5 py-0.5 rounded-md bg-slate-900/85 text-white text-[9px] font-mono font-bold shadow-xs">
                      {tyreSize}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`${isSaved ? 'Unsave' : 'Save'} ${p.title}`}
                    aria-pressed={isSaved}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const ids = isSaved ? saved.filter((id) => id !== p.id) : [p.id, ...saved];
                      setSaved(ids);
                      if (!writeIds(SAVED_KEY, ids)) {
                        setMessage('Could not save to browser storage.');
                      }
                    }}
                    className={`absolute top-1.5 right-1.5 w-7 h-7 rounded-full flex items-center justify-center border shadow-xs transition-all cursor-pointer ${
                      isSaved
                        ? 'bg-red-50 border-red-200 text-[#e31b23]'
                        : 'bg-white/90 border-slate-200 text-slate-400 hover:text-[#e31b23]'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                  </button>
                </a>

                <div className="flex-1 flex flex-col justify-between min-w-0 py-0.5">
                  <div>
                    <div className="flex items-center gap-1.5 mb-2 flex-nowrap">
                      <span
                        className="inline-flex items-center justify-center h-7 min-w-[52px] max-w-[68px] px-2 rounded-lg bg-white border border-slate-200/90 shadow-2xs shrink-0"
                        title={p.brand}
                      >
                        {brandMeta?.image ? (
                          <img
                            src={brandMeta.image}
                            alt={p.brand}
                            className="h-5 w-full object-contain"
                            loading="lazy"
                          />
                        ) : (
                          <span className="text-[10px] font-extrabold text-slate-800 uppercase truncate">
                            {p.brand}
                          </span>
                        )}
                      </span>
                      <span
                        className="inline-flex items-center justify-center h-7 min-w-[52px] max-w-[68px] px-2 rounded-lg bg-slate-50 border border-slate-200/80 shrink-0"
                        title={catLabel}
                      >
                        {catMeta?.image ? (
                          <img
                            src={catMeta.image}
                            alt={catLabel}
                            className="h-5 w-full object-contain"
                            loading="lazy"
                          />
                        ) : (
                          <span className="text-[10px] font-bold text-slate-600 truncate">
                            {catLabel}
                          </span>
                        )}
                      </span>
                    </div>

                    <a
                      href={`/product/${p.slug}`}
                      className="block text-sm sm:text-[15px] font-extrabold text-slate-900 line-clamp-2 hover:text-[#e31b23] transition-colors leading-snug"
                    >
                      {p.title}
                    </a>
                  </div>

                  <div className="pt-2.5 mt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-base sm:text-lg font-black text-[#e31b23] font-display tracking-tight">
                      {money(p.price)}
                    </span>

                    <button
                      type="button"
                      onClick={() => toggleCompareProduct(p)}
                      aria-pressed={isComparing}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer shrink-0 ${
                        isComparing
                          ? 'bg-[#e31b23] text-white shadow-xs'
                          : 'bg-slate-900 hover:bg-[#e31b23] text-white'
                      }`}
                    >
                      {isComparing ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Added</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>Compare</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
