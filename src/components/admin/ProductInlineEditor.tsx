import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, Save, X, Upload, Image as ImageIcon } from 'lucide-react';
import type { Product } from '../../types';
import { getAdminSession, getLiveProducts, saveSingleProduct, subscribeAdmin } from '../../utils/adminStore';
import { fetchProductById, invalidateProductCache } from '../../services/productService';
import { compressProductImageFile } from '../../utils/imageCompress';

type ActiveField = 'title' | 'description' | 'price' | 'image' | 'specs' | null;

function createPencilButton(label: string, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className =
    'tl-inline-edit-btn inline-flex items-center gap-1 ml-2 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-[#e31b23] text-white text-[11px] font-bold tracking-normal leading-none font-sans whitespace-nowrap shadow-sm transition-colors cursor-pointer align-middle';
  btn.style.letterSpacing = '0.01em';
  btn.title = label;
  btn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`;
  const caption = document.createElement('span');
  caption.textContent = label;
  btn.append(caption);
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });
  return btn;
}

export default function ProductInlineEditor({
  product,
  onProductUpdated,
}: {
  product: Product;
  onProductUpdated?: (p: Product) => void;
}) {
  const [liveProduct, setLiveProduct] = useState<Product>(() => {
    const cached = getLiveProducts().find((p) => p.id === product.id || p.slug === product.slug);
    return cached || product;
  });
  const [editEnabled, setEditEnabled] = useState(false);
  const [activeField, setActiveField] = useState<ActiveField>(null);
  const [saving, setSaving] = useState(false);

  // Field drafts
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [priceDraft, setPriceDraft] = useState(0);
  const [origPriceDraft, setOrigPriceDraft] = useState(0);
  const [imgDraft, setImgDraft] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [specsDraft, setSpecsDraft] = useState<Array<{ key: string; value: string }>>([]);

  useEffect(() => {
    const syncAuth = () => {
      const s = getAdminSession();
      setEditEnabled(Boolean(s && s.editMode));
    };
    syncAuth();
    const unsub = subscribeAdmin((s) => setEditEnabled(Boolean(s && s.editMode)));

    fetchProductById(product.id).then((fresh) => {
      if (fresh) setLiveProduct(fresh);
    });

    const onSaved = (ev: Event) => {
      const updated = (ev as CustomEvent<{ product?: Product }>)?.detail?.product;
      if (updated && (updated.id === product.id || updated.slug === product.slug)) {
        setLiveProduct(updated);
      }
    };
    window.addEventListener('tyrelink:product-saved', onSaved);
    return () => {
      unsub();
      window.removeEventListener('tyrelink:product-saved', onSaved);
    };
  }, [product.id, product.slug]);

  // Keep static DOM elements synced with liveProduct + inject inline pencil buttons when editEnabled
  useEffect(() => {
    if (typeof document === 'undefined') return;

    // 1. Sync static DOM text & images
    const h1 = document.querySelector<HTMLElement>('.pd-summary h1');
    if (h1) {
      // Preserve or set text node safely
      const existingBtn = h1.querySelector('.tl-inline-edit-btn');
      h1.textContent = liveProduct.title;
      if (existingBtn) h1.appendChild(existingBtn);
    }

    const desc = document.querySelector<HTMLElement>('.pd-description');
    if (desc) {
      desc.textContent = liveProduct.shortDescription || '';
    }

    const priceWrap = document.querySelector<HTMLElement>('.pd-price');
    if (priceWrap) {
      const price = document.createElement('strong');
      const isAskPrice = Boolean(liveProduct.priceOnRequest) || Number(liveProduct.price) <= 0;
      if (isAskPrice) {
        price.textContent = "Call / WhatsApp for Today's Price";
        price.style.fontSize = 'clamp(20px, 2.2vw, 28px)';
      } else {
        price.textContent = `Rs. ${Number(liveProduct.price).toLocaleString('en-US')}`;
      }
      priceWrap.replaceChildren(price);
      if (!isAskPrice && liveProduct.originalPrice && liveProduct.originalPrice > liveProduct.price) {
        const original = document.createElement('del');
        original.textContent = `Rs. ${Number(liveProduct.originalPrice).toLocaleString('en-US')}`;
        priceWrap.append(original);
      }
    }

    const mainImg = document.querySelector<HTMLImageElement>('#gallery-main-stage img');
    if (mainImg && liveProduct.featuredImage) {
      mainImg.src = liveProduct.featuredImage;
    }

    const specsDl = document.querySelector<HTMLElement>('.pd-specs');
    if (specsDl) {
      const entries = Object.entries(liveProduct.specs || {}).filter(
        ([k]) => k.toLowerCase() !== 'warranty'
      );
      entries.push(['Brand', liveProduct.brand || '']);
      specsDl.replaceChildren(...entries.map(([key, value]) => {
        const row = document.createElement('div');
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        term.textContent = key;
        detail.textContent = String(value);
        row.append(term, detail);
        return row;
      }));
    }

    // 2. Remove existing inline pencil triggers before re-attaching
    document.querySelectorAll('.tl-inline-edit-btn, .tl-inline-specs-bar').forEach((el) => el.remove());

    if (!editEnabled) return;

    // Attach pencil buttons
    if (h1) {
      h1.appendChild(
        createPencilButton('Edit Title', () => {
          setTitleDraft(liveProduct.title);
          setActiveField('title');
        })
      );
    }

    if (desc) {
      desc.appendChild(
        createPencilButton('Edit Text', () => {
          setDescDraft(liveProduct.shortDescription || '');
          setActiveField('description');
        })
      );
    }

    if (priceWrap) {
      priceWrap.appendChild(
        createPencilButton('Edit Price', () => {
          setPriceDraft(Number(liveProduct.price) || 0);
          setOrigPriceDraft(Number(liveProduct.originalPrice) || 0);
          setActiveField('price');
        })
      );
    }

    const galleryWrap = document.querySelector<HTMLElement>('.pd-gallery-wrap');
    if (galleryWrap) {
      const imgBtn = createPencilButton('Edit Photo', () => {
        setImgDraft(liveProduct.featuredImage || '');
        setActiveField('image');
      });
      imgBtn.style.marginLeft = '0';
      imgBtn.style.marginTop = '8px';
      galleryWrap.appendChild(imgBtn);
    }

    if (specsDl && specsDl.parentElement) {
      const bar = document.createElement('div');
      bar.className = 'tl-inline-specs-bar flex items-center gap-2 mb-3';
      bar.appendChild(
        createPencilButton('Edit / Add Specs', () => {
          const rows = Object.entries(liveProduct.specs || {})
            .filter(([k]) => k.toLowerCase() !== 'warranty')
            .map(([key, value]) => ({ key, value: String(value) }));
          setSpecsDraft(rows.length ? rows : [{ key: 'Size', value: '' }]);
          setActiveField('specs');
        })
      );
      specsDl.parentElement.insertBefore(bar, specsDl);
    }

    return () => {
      document.querySelectorAll('.tl-inline-edit-btn, .tl-inline-specs-bar').forEach((el) => el.remove());
    };
  }, [liveProduct, editEnabled]);

  async function savePatch(patch: Partial<Product>) {
    setSaving(true);
    const updated: Product = { ...liveProduct, ...patch };
    const res = await saveSingleProduct(updated, false);
    setSaving(false);
    if (!res.success) {
      window.alert(res.error || 'Could not save changes to server. Please check your admin login.');
      return;
    }
    invalidateProductCache();
    const finalProd = res.product || updated;
    setLiveProduct(finalProd);
    if (onProductUpdated) onProductUpdated(finalProd);
    window.dispatchEvent(new CustomEvent('tyrelink:product-saved', { detail: { product: finalProd } }));
    setActiveField(null);
  }

  if (!activeField) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 text-white p-5 space-y-4 shadow-2xl text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <span className="font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
            <Pencil className="w-3.5 h-3.5" />
            <span>
              {activeField === 'title' && 'Edit Product Title'}
              {activeField === 'description' && 'Edit Description'}
              {activeField === 'price' && 'Edit Product Price'}
              {activeField === 'image' && 'Edit Product Photo'}
              {activeField === 'specs' && 'Edit / Add Specifications'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setActiveField(null)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {activeField === 'title' && (
          <div className="space-y-3">
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-bold"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveField(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || !titleDraft.trim()}
                onClick={() => savePatch({ title: titleDraft.trim() })}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Title'}</span>
              </button>
            </div>
          </div>
        )}

        {activeField === 'description' && (
          <div className="space-y-3">
            <textarea
              rows={3}
              value={descDraft}
              onChange={(e) => setDescDraft(e.target.value)}
              className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveField(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => savePatch({ shortDescription: descDraft.trim() })}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Text'}</span>
              </button>
            </div>
          </div>
        )}

        {activeField === 'price' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold text-slate-300">Selling Price (Rs.) *</span>
                <input
                  type="number"
                  min="100"
                  value={priceDraft || ''}
                  onChange={(e) => setPriceDraft(Number(e.target.value))}
                  className="w-full h-11 px-3 rounded-xl bg-slate-950 border border-slate-700 text-red-400 font-mono font-bold text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-300">Original Price (Rs.)</span>
                <input
                  type="number"
                  min="0"
                  value={origPriceDraft || ''}
                  onChange={(e) => setOrigPriceDraft(Number(e.target.value))}
                  className="w-full h-11 px-3 rounded-xl bg-slate-950 border border-slate-700 text-slate-300 font-mono text-sm"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveField(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || priceDraft < 0}
                onClick={() =>
                  savePatch({
                    price: priceDraft,
                    originalPrice: origPriceDraft > priceDraft ? origPriceDraft : undefined,
                    priceOnRequest: priceDraft <= 0,
                  })
                }
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Price'}</span>
              </button>
            </div>
          </div>
        )}

        {activeField === 'image' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-300 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                <span>Product Photo</span>
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{compressing ? 'Compressing...' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setCompressing(true);
                    try {
                      const res = await compressProductImageFile(file);
                      setImgDraft(res.dataUrl);
                    } finally {
                      setCompressing(false);
                    }
                  }}
                />
              </label>
            </div>
            <input
              type="text"
              value={imgDraft}
              onChange={(e) => setImgDraft(e.target.value)}
              placeholder="/images/... or paste URL"
              className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono"
            />
            {imgDraft && (
              <div className="p-2 rounded-xl bg-white flex justify-center">
                <img src={imgDraft} alt="Preview" className="h-32 object-contain" />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveField(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || !imgDraft.trim()}
                onClick={() =>
                  savePatch({
                    featuredImage: imgDraft.trim(),
                    images: [
                      imgDraft.trim(),
                      ...(liveProduct.images || []).filter((x) => x !== liveProduct.featuredImage && x !== imgDraft.trim()),
                    ],
                  })
                }
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Photo'}</span>
              </button>
            </div>
          </div>
        )}

        {activeField === 'specs' && (
          <div className="space-y-3">
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {specsDraft.map((row, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={row.key}
                    onChange={(e) =>
                      setSpecsDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, key: e.target.value } : x)))
                    }
                    placeholder="Label (e.g. Size)"
                    className="w-1/3 h-9 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                  <input
                    type="text"
                    value={row.value}
                    onChange={(e) =>
                      setSpecsDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))
                    }
                    placeholder="Value (e.g. 90/90-17)"
                    className="flex-1 h-9 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setSpecsDraft((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 rounded-lg text-red-400 hover:bg-red-500/15 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setSpecsDraft((prev) => [...prev, { key: '', value: '' }])}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Row</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveField(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    const obj: Record<string, string> = {};
                    specsDraft.forEach((r) => {
                      if (r.key.trim() && r.value.trim()) obj[r.key.trim()] = r.value.trim();
                    });
                    savePatch({ specs: obj });
                  }}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Specs'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

