import React, { useState, useEffect } from 'react';
import { X, Save, Upload, Plus, Trash2, Image as ImageIcon, AlertCircle } from 'lucide-react';
import {
  getLiveHomeSections,
  saveLiveHomeSections,
  syncHomeSectionsFromApi,
  uploadOptimizedImage,
} from '../../utils/adminStore';
import { compressProductImageFile } from '../../utils/imageCompress';
import type { HomeSectionsConfig } from '../../types';

type SectionKey = 'accessories' | 'batteries' | 'featured' | 'trust' | 'whatsappOrder' | 'about' | 'contact' | 'faq';

function isSafeImageRef(value: string): boolean {
  const v = (value || '').trim();
  if (!v) return false;
  if (v.startsWith('/')) return true;
  if (/^https?:\/\//i.test(v)) return true;
  if (/^data:image\/(webp|jpeg|jpg|png|avif);base64,/i.test(v)) return true;
  return false;
}

export default function HomeSectionsInlineEditor() {
  const [activeSection, setActiveSection] = useState<SectionKey | null>(null);
  const [draft, setDraft] = useState<HomeSectionsConfig>(() => getLiveHomeSections());
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const sec = (e as CustomEvent<{ section?: SectionKey }>)?.detail?.section;
      if (!sec) return;
      setErrorMsg(null);
      setDraft(getLiveHomeSections());
      syncHomeSectionsFromApi()
        .then((fresh) => setDraft(fresh))
        .catch(() => {});
      setActiveSection(sec);
    };
    window.addEventListener('tyrelink:edit-home-section', onOpen);
    return () => window.removeEventListener('tyrelink:edit-home-section', onOpen);
  }, []);

  if (!activeSection) return null;

  const uploadImg = async (
    key: string,
    file: File | undefined,
    onDone: (url: string) => void,
    preset: 'hero' | 'tile' = 'tile'
  ) => {
    if (!file) return;
    setErrorMsg(null);
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (PNG, JPG, WebP, or AVIF).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Image file is too large (max 10 MB before optimization).');
      return;
    }
    setUploadingKey(key);
    try {
      const opts =
        preset === 'hero'
          ? { maxDimension: 960, maxBytes: 75 * 1024 }
          : { maxDimension: 520, maxBytes: 42 * 1024 };
      const res = await compressProductImageFile(file, opts);
      const storedUrl = await uploadOptimizedImage(res.dataUrl);
      onDone(storedUrl);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not optimize this image. Please try another file.');
    } finally {
      setUploadingKey(null);
    }
  };

  const validateDraft = (): string | null => {
    if (activeSection === 'trust' && draft.trust) {
      if (!draft.trust.titleLine1.trim() || !draft.trust.titleLine2.trim()) {
        return 'Heading lines cannot be empty.';
      }
      for (const item of draft.trust.items) {
        if (!item.title.trim() || !item.description.trim()) {
          return 'Each card must have both a title and description.';
        }
        if (!isSafeImageRef(item.image)) {
          return `Card "${item.title || 'Untitled'}" needs a valid image URL or uploaded photo.`;
        }
      }
    }
    if (activeSection === 'whatsappOrder' && draft.whatsappOrder) {
      if (!draft.whatsappOrder.title.trim()) return 'Section title cannot be empty.';
      const validImgs = draft.whatsappOrder.images.map((s) => s.trim()).filter(Boolean);
      if (validImgs.length === 0) return 'Add at least one image for the showcase.';
      if (validImgs.some((img) => !isSafeImageRef(img))) {
        return 'One or more showcase images have an invalid URL.';
      }
    }
    if (activeSection === 'about' && draft.about) {
      if (!isSafeImageRef(draft.about.heroImage)) return 'Showroom image must be a valid image URL or uploaded photo.';
      if (!draft.about.approachTitle.trim()) return 'Approach heading cannot be empty.';
      for (const item of draft.about.approaches) {
        if (!item.title.trim() || !item.description.trim()) {
          return 'Each approach card must have a title and description.';
        }
        if (!isSafeImageRef(item.image)) {
          return `Approach card "${item.title}" needs a valid image.`;
        }
      }
    }
    if (activeSection === 'contact' && draft.contact) {
      if (!draft.contact.openingHours.trim()) return 'Opening hours cannot be empty.';
      if (!draft.contact.address.trim()) return 'Address cannot be empty.';
      const cleanPhones = draft.contact.phones.map((p) => p.trim()).filter(Boolean);
      if (cleanPhones.length === 0) return 'Provide at least one telephone number.';
      if (cleanPhones.some((p) => p.replace(/[^0-9+]/g, '').length < 7)) {
        return 'Enter valid telephone numbers (at least 7 digits).';
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.contact.email.trim())) {
        return 'Enter a valid email address.';
      }
      const gallery = draft.contact.gallery || [];
      if (gallery.length === 0 || gallery.some((g) => !isSafeImageRef(g.image))) {
        return 'Each showroom gallery slide needs a valid image URL or uploaded photo.';
      }
    }
    if (activeSection === 'faq' && draft.faq) {
      if (!draft.faq.title.trim()) return 'FAQ heading cannot be empty.';
      if (!Array.isArray(draft.faq.items) || draft.faq.items.length === 0) {
        return 'Keep at least one FAQ item.';
      }
      for (const item of draft.faq.items) {
        if (!item.question.trim() || !item.answer.trim()) {
          return 'Every FAQ item must have both a question and an answer.';
        }
      }
    }
    return null;
  };

  const handleSave = async () => {
    setErrorMsg(null);
    const validationError = validateDraft();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }
    setSaving(true);
    const sanitized: HomeSectionsConfig = {
      ...draft,
      whatsappOrder: draft.whatsappOrder
        ? { ...draft.whatsappOrder, images: draft.whatsappOrder.images.map((s) => s.trim()).filter(Boolean) }
        : draft.whatsappOrder,
      contact: draft.contact
        ? {
            ...draft.contact,
            locationTitle: draft.contact.locationTitle.trim(),
            address: draft.contact.address.trim(),
            openingHours: draft.contact.openingHours.trim(),
            phones: draft.contact.phones.map((p) => p.trim()).filter(Boolean),
            email: draft.contact.email.trim(),
            gallery: (draft.contact.gallery || []).map((g) => ({
              image: g.image.trim(),
              caption: (g.caption || '').trim(),
            })).filter((g) => g.image),
          }
        : draft.contact,
    };
    const res = await saveLiveHomeSections(sanitized);
    setSaving(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Failed to save changes. Please try again.');
      return;
    }
    setActiveSection(null);
  };

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#141418] border border-slate-700 text-white p-5 sm:p-6 space-y-5 shadow-2xl text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-amber-400" />
            <h3 className="font-black text-sm uppercase tracking-wider text-white">
              {activeSection === 'accessories' && 'Edit Accessories Section'}
              {activeSection === 'batteries' && 'Edit Batteries Section'}
              {activeSection === 'featured' && 'Edit Featured Products Section'}
              {activeSection === 'trust' && 'Edit Good Advice Section & Cards'}
              {activeSection === 'whatsappOrder' && 'Edit WhatsApp Order Showcase'}
              {activeSection === 'about' && 'Edit About Page Images & Cards'}
              {activeSection === 'contact' && 'Edit Contact Details'}
              {activeSection === 'faq' && 'Edit FAQs (Add, Edit & Delete)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setActiveSection(null)}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ACCESSORIES EDITOR */}
        {activeSection === 'accessories' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Title</span>
                <input
                  type="text"
                  value={draft.accessories.title}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, accessories: { ...p.accessories, title: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Subtitle</span>
                <input
                  type="text"
                  value={draft.accessories.description}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      accessories: { ...p.accessories, description: e.target.value },
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Explore Link Text</span>
                <input
                  type="text"
                  value={draft.accessories.ctaText}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      accessories: { ...p.accessories, ctaText: e.target.value },
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Explore Link URL</span>
                <input
                  type="text"
                  value={draft.accessories.ctaUrl}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      accessories: { ...p.accessories, ctaUrl: e.target.value },
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                />
              </label>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center gap-3">
              <img
                src={draft.accessories.heroImage}
                alt="Hero"
                className="w-20 h-14 object-contain rounded-lg bg-white p-1"
              />
              <input
                type="text"
                value={draft.accessories.heroImage}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    accessories: { ...p.accessories, heroImage: e.target.value },
                  }))
                }
                className="flex-1 min-w-[180px] h-9 px-3 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingKey === 'acc-hero' ? 'Uploading...' : 'Upload Main Photo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    uploadImg('acc-hero', e.target.files?.[0], (url) =>
                      setDraft((p) => ({
                        ...p,
                        accessories: { ...p.accessories, heroImage: url },
                      }))
                    );
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="font-bold text-slate-300 uppercase tracking-wider text-[11px]">
                Accessory Cards ({draft.accessories.items.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    accessories: {
                      ...p.accessories,
                      items: [
                        ...p.accessories.items,
                        {
                          id: `acc-${Date.now()}`,
                          name: 'New Accessory',
                          image: '/hero-tyre.png',
                          url: '/shop',
                        },
                      ],
                    },
                  }))
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Card</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {draft.accessories.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2"
                >
                  <div className="flex items-center gap-2.5">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-12 h-12 object-contain rounded-lg bg-white p-1 shrink-0"
                    />
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          accessories: {
                            ...p.accessories,
                            items: p.accessories.items.map((it, i) =>
                              i === idx ? { ...it, name: e.target.value } : it
                            ),
                          },
                        }))
                      }
                      className="flex-1 h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-white font-bold"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          accessories: {
                            ...p.accessories,
                            items: p.accessories.items.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                      className="p-1.5 rounded-lg bg-red-600/15 hover:bg-red-600/25 text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.url}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          accessories: {
                            ...p.accessories,
                            items: p.accessories.items.map((it, i) =>
                              i === idx ? { ...it, url: e.target.value } : it
                            ),
                          },
                        }))
                      }
                      placeholder="Click URL (/shop, /product/..., https://wa.me/...)"
                      className="flex-1 h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 font-mono text-[11px]"
                    />
                    <label className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer shrink-0">
                      <Upload className="w-3 h-3" />
                      <span>{uploadingKey === `acc-${idx}` ? '...' : 'Photo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          uploadImg(`acc-${idx}`, e.target.files?.[0], (url) =>
                            setDraft((p) => ({
                              ...p,
                              accessories: {
                                ...p.accessories,
                                items: p.accessories.items.map((it, i) =>
                                  i === idx ? { ...it, image: url } : it
                                ),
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
        )}

        {/* BATTERIES EDITOR */}
        {activeSection === 'batteries' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Title</span>
                <input
                  type="text"
                  value={draft.batteries.title}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, batteries: { ...p.batteries, title: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Description</span>
                <input
                  type="text"
                  value={draft.batteries.description}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      batteries: { ...p.batteries, description: e.target.value },
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Button Text</span>
                <input
                  type="text"
                  value={draft.batteries.ctaText}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      batteries: { ...p.batteries, ctaText: e.target.value },
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Button Click URL</span>
                <input
                  type="text"
                  value={draft.batteries.ctaUrl}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      batteries: { ...p.batteries, ctaUrl: e.target.value },
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                />
              </label>
            </div>
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center gap-3">
              <img
                src={draft.batteries.image}
                alt="Batteries"
                className="w-24 h-14 object-contain rounded-lg bg-white p-1"
              />
              <input
                type="text"
                value={draft.batteries.image}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, batteries: { ...p.batteries, image: e.target.value } }))
                }
                className="flex-1 min-w-[180px] h-9 px-3 rounded-lg bg-slate-900 border border-slate-800 text-white font-mono"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingKey === 'bat-img' ? 'Uploading...' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    uploadImg('bat-img', e.target.files?.[0], (url) =>
                      setDraft((p) => ({ ...p, batteries: { ...p.batteries, image: url } }))
                    );
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* FEATURED PRODUCTS EDITOR */}
        {activeSection === 'featured' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Section Title</span>
                <input
                  type="text"
                  value={draft.featured.title}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, featured: { ...p.featured, title: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Top Link Text</span>
                <input
                  type="text"
                  value={draft.featured.ctaText}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, featured: { ...p.featured, ctaText: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Top Link URL</span>
                <input
                  type="text"
                  value={draft.featured.ctaUrl}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, featured: { ...p.featured, ctaUrl: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                />
              </label>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="font-bold text-slate-300 uppercase tracking-wider text-[11px]">
                Featured Cards ({draft.featured.items.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  setDraft((p) => ({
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
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Card</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {draft.featured.items.map((fp, idx) => (
                <div
                  key={fp.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2"
                >
                  <div className="flex items-start gap-2.5">
                    <img
                      src={fp.image}
                      alt={fp.name}
                      className="w-12 h-12 object-contain rounded-lg bg-white p-1 shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={fp.name}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              featured: {
                                ...p.featured,
                                items: p.featured.items.map((it, i) =>
                                  i === idx ? { ...it, name: e.target.value } : it
                                ),
                              },
                            }))
                          }
                          className="flex-1 h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-white font-bold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              featured: {
                                ...p.featured,
                                items: p.featured.items.filter((_, i) => i !== idx),
                              },
                            }))
                          }
                          className="p-1.5 rounded-lg bg-red-600/15 hover:bg-red-600/25 text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={fp.subtitle || ''}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            featured: {
                              ...p.featured,
                              items: p.featured.items.map((it, i) =>
                                i === idx ? { ...it, subtitle: e.target.value } : it
                              ),
                            },
                          }))
                        }
                        placeholder="Subtitle"
                        className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 text-[11px]"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={fp.url}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          featured: {
                            ...p.featured,
                            items: p.featured.items.map((it, i) =>
                              i === idx ? { ...it, url: e.target.value } : it
                            ),
                          },
                        }))
                      }
                      placeholder="Click URL (/product/..., /shop, https://wa.me/...)"
                      className="flex-1 h-8 px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200 font-mono text-[11px]"
                    />
                    <label className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold cursor-pointer shrink-0">
                      <Upload className="w-3 h-3" />
                      <span>{uploadingKey === `fp-${idx}` ? '...' : 'Photo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          uploadImg(`fp-${idx}`, e.target.files?.[0], (url) =>
                            setDraft((p) => ({
                              ...p,
                              featured: {
                                ...p.featured,
                                items: p.featured.items.map((it, i) =>
                                  i === idx ? { ...it, image: url } : it
                                ),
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
        )}

        {/* TRUST ("Good advice. Every mile ahead.") EDITOR */}
        {activeSection === 'trust' && draft.trust && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Heading Line 1</span>
                <input
                  type="text"
                  value={draft.trust.titleLine1}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, trust: { ...p.trust!, titleLine1: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Heading Line 2</span>
                <input
                  type="text"
                  value={draft.trust.titleLine2}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, trust: { ...p.trust!, titleLine2: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-slate-400 font-bold">Intro Description</span>
              <textarea
                rows={2}
                value={draft.trust.description}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, trust: { ...p.trust!, description: e.target.value } }))
                }
                className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </label>
            <div className="space-y-2.5">
              <span className="text-slate-400 font-bold block">4 Feature Cards (Images & Text)</span>
              {draft.trust.items.map((item, idx) => (
                <div key={item.id || idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex items-center gap-3">
                    <img src={item.image} alt={item.title} className="w-20 h-12 object-cover rounded-lg bg-slate-900 shrink-0" />
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Card Title"
                        value={item.title}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            trust: {
                              ...p.trust!,
                              items: p.trust!.items.map((it, i) => (i === idx ? { ...it, title: e.target.value } : it)),
                            },
                          }))
                        }
                        className="h-8 px-2.5 rounded bg-slate-900 border border-slate-800 text-white font-bold"
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="Image URL"
                          value={item.image}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              trust: {
                                ...p.trust!,
                                items: p.trust!.items.map((it, i) => (i === idx ? { ...it, image: e.target.value } : it)),
                              },
                            }))
                          }
                          className="flex-1 h-8 px-2.5 rounded bg-slate-900 border border-slate-800 text-slate-300 font-mono text-[11px]"
                        />
                        <label className="inline-flex items-center gap-1 px-2.5 h-8 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer shrink-0">
                          <Upload className="w-3 h-3" />
                          <span>{uploadingKey === `trust-${idx}` ? '...' : 'Photo'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/avif"
                            className="hidden"
                            onChange={(e) => {
                              uploadImg(`trust-${idx}`, e.target.files?.[0], (url) =>
                                setDraft((p) => ({
                                  ...p,
                                  trust: {
                                    ...p.trust!,
                                    items: p.trust!.items.map((it, i) => (i === idx ? { ...it, image: url } : it)),
                                  },
                                }))
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Card description"
                    value={item.description}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        trust: {
                          ...p.trust!,
                          items: p.trust!.items.map((it, i) => (i === idx ? { ...it, description: e.target.value } : it)),
                        },
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded bg-slate-900 border border-slate-800 text-slate-200"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* WHATSAPP ORDER SHOWCASE ("Not sure what fits?") EDITOR */}
        {activeSection === 'whatsappOrder' && draft.whatsappOrder && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Title</span>
                <input
                  type="text"
                  value={draft.whatsappOrder.title}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, whatsappOrder: { ...p.whatsappOrder!, title: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Subtitle</span>
                <input
                  type="text"
                  value={draft.whatsappOrder.description}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, whatsappOrder: { ...p.whatsappOrder!, description: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-400 font-bold">Right-Side Showcase Images (Auto-optimized WebP)</span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      whatsappOrder: {
                        ...p.whatsappOrder!,
                        images: [...p.whatsappOrder!.images, '/images/legacy/yokohama-tyres.jpg'],
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Image
                </button>
              </div>
              {draft.whatsappOrder.images.map((imgUrl, idx) => (
                <div key={idx} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3">
                  <img src={imgUrl} alt={`Slide ${idx + 1}`} className="w-16 h-12 object-contain rounded bg-white p-1 shrink-0" />
                  <input
                    type="text"
                    value={imgUrl}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        whatsappOrder: {
                          ...p.whatsappOrder!,
                          images: p.whatsappOrder!.images.map((u, i) => (i === idx ? e.target.value : u)),
                        },
                      }))
                    }
                    className="flex-1 h-8 px-2.5 rounded bg-slate-900 border border-slate-800 text-slate-300 font-mono text-[11px]"
                  />
                  <label className="inline-flex items-center gap-1 px-2.5 h-8 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer shrink-0">
                    <Upload className="w-3 h-3" />
                    <span>{uploadingKey === `wa-${idx}` ? '...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/avif"
                      className="hidden"
                      onChange={(e) => {
                        uploadImg(`wa-${idx}`, e.target.files?.[0], (url) =>
                          setDraft((p) => ({
                            ...p,
                            whatsappOrder: {
                              ...p.whatsappOrder!,
                              images: p.whatsappOrder!.images.map((u, i) => (i === idx ? url : u)),
                            },
                          }))
                        );
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {draft.whatsappOrder!.images.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          whatsappOrder: {
                            ...p.whatsappOrder!,
                            images: p.whatsappOrder!.images.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                      className="p-1.5 rounded bg-red-950/60 hover:bg-red-900 text-red-300 cursor-pointer"
                      aria-label="Remove image"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ABOUT PAGE EDITOR */}
        {activeSection === 'about' && draft.about && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <span className="text-slate-400 font-bold block">Showroom Photo & Badge</span>
              <div className="flex flex-wrap items-center gap-3">
                <img src={draft.about.heroImage} alt="Showroom" className="w-24 h-14 object-cover rounded-lg bg-slate-900" />
                <input
                  type="text"
                  value={draft.about.heroImage}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, about: { ...p.about!, heroImage: e.target.value } }))
                  }
                  className="flex-1 min-w-[180px] h-8 px-2.5 rounded bg-slate-900 border border-slate-800 text-slate-300 font-mono text-[11px]"
                />
                <label className="inline-flex items-center gap-1 px-3 h-8 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingKey === 'about-hero' ? '...' : 'Upload'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/avif"
                    className="hidden"
                    onChange={(e) => {
                      uploadImg('about-hero', e.target.files?.[0], (url) =>
                        setDraft((p) => ({ ...p, about: { ...p.about!, heroImage: url } })),
                        'hero'
                      );
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <input
                type="text"
                placeholder="Badge text (e.g. Walasmulla · Since 1994)"
                value={draft.about.heroBadge}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, about: { ...p.about!, heroBadge: e.target.value } }))
                }
                className="w-full h-8 px-2.5 rounded bg-slate-900 border border-slate-800 text-white"
              />
            </div>

            <div className="space-y-2.5">
              <span className="text-slate-400 font-bold block">3 Approach Cards (Images & Content)</span>
              {draft.about.approaches.map((item, idx) => (
                <div key={item.id || idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex items-center gap-3">
                    <img src={item.image} alt={item.title} className="w-20 h-12 object-cover rounded-lg bg-slate-900 shrink-0" />
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Title"
                        value={item.title}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            about: {
                              ...p.about!,
                              approaches: p.about!.approaches.map((it, i) => (i === idx ? { ...it, title: e.target.value } : it)),
                            },
                          }))
                        }
                        className="h-8 px-2.5 rounded bg-slate-900 border border-slate-800 text-white font-bold"
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="Image URL"
                          value={item.image}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              about: {
                                ...p.about!,
                                approaches: p.about!.approaches.map((it, i) => (i === idx ? { ...it, image: e.target.value } : it)),
                              },
                            }))
                          }
                          className="flex-1 h-8 px-2.5 rounded bg-slate-900 border border-slate-800 text-slate-300 font-mono text-[11px]"
                        />
                        <label className="inline-flex items-center gap-1 px-2.5 h-8 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer shrink-0">
                          <Upload className="w-3 h-3" />
                          <span>{uploadingKey === `about-${idx}` ? '...' : 'Photo'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/avif"
                            className="hidden"
                            onChange={(e) => {
                              uploadImg(`about-${idx}`, e.target.files?.[0], (url) =>
                                setDraft((p) => ({
                                  ...p,
                                  about: {
                                    ...p.about!,
                                    approaches: p.about!.approaches.map((it, i) => (i === idx ? { ...it, image: url } : it)),
                                  },
                                }))
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Description"
                    value={item.description}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        about: {
                          ...p.about!,
                          approaches: p.about!.approaches.map((it, i) => (i === idx ? { ...it, description: e.target.value } : it)),
                        },
                      }))
                    }
                    className="w-full h-8 px-2.5 rounded bg-slate-900 border border-slate-800 text-slate-200"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CONTACT PAGE EDITOR */}
        {activeSection === 'contact' && draft.contact && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-slate-400 font-bold">Location Heading</span>
              <input
                type="text"
                value={draft.contact.locationTitle}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, contact: { ...p.contact!, locationTitle: e.target.value } }))
                }
                className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400 font-bold">Address</span>
              <textarea
                rows={2}
                value={draft.contact.address}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, contact: { ...p.contact!, address: e.target.value } }))
                }
                className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Opening Hours</span>
                <input
                  type="text"
                  value={draft.contact.openingHours}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, contact: { ...p.contact!, openingHours: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Email</span>
                <input
                  type="email"
                  value={draft.contact.email}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, contact: { ...p.contact!, email: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-400 font-bold">Telephone Numbers</span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      contact: { ...p.contact!, phones: [...p.contact!.phones, ''] },
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Phone
                </button>
              </div>
              {draft.contact.phones.map((phone, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="tel"
                    value={phone}
                    placeholder="071 250 0420"
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        contact: {
                          ...p.contact!,
                          phones: p.contact!.phones.map((ph, i) => (i === idx ? e.target.value : ph)),
                        },
                      }))
                    }
                    className="flex-1 h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white font-mono"
                  />
                  {draft.contact!.phones.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          contact: {
                            ...p.contact!,
                            phones: p.contact!.phones.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                      className="p-2 rounded-lg bg-red-950/60 hover:bg-red-900 text-red-300 cursor-pointer"
                      aria-label="Remove phone"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-slate-400 font-bold">Showroom Gallery Slides (Auto-optimized WebP)</span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      contact: {
                        ...p.contact!,
                        gallery: [
                          ...(p.contact!.gallery || []),
                          { image: '/images/contact/awards-showcase.webp', caption: '' },
                        ],
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Slide
                </button>
              </div>
              {(draft.contact.gallery || []).map((slide, idx) => (
                <div key={idx} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3">
                  <img src={slide.image} alt={`Slide ${idx + 1}`} className="w-20 h-10 object-cover rounded bg-slate-900 shrink-0" />
                  <input
                    type="text"
                    value={slide.image}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        contact: {
                          ...p.contact!,
                          gallery: (p.contact!.gallery || []).map((g, i) =>
                            i === idx ? { ...g, image: e.target.value } : g
                          ),
                        },
                      }))
                    }
                    className="flex-1 h-8 px-2.5 rounded bg-slate-900 border border-slate-800 text-slate-300 font-mono text-[11px]"
                  />
                  <label className="inline-flex items-center gap-1 px-2.5 h-8 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer shrink-0">
                    <Upload className="w-3 h-3" />
                    <span>{uploadingKey === `ct-gal-${idx}` ? '...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/avif"
                      className="hidden"
                      onChange={(e) => {
                        uploadImg(
                          `ct-gal-${idx}`,
                          e.target.files?.[0],
                          (url) =>
                            setDraft((p) => ({
                              ...p,
                              contact: {
                                ...p.contact!,
                                gallery: (p.contact!.gallery || []).map((g, i) =>
                                  i === idx ? { ...g, image: url } : g
                                ),
                              },
                            })),
                          'hero'
                        );
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {(draft.contact!.gallery || []).length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          contact: {
                            ...p.contact!,
                            gallery: (p.contact!.gallery || []).filter((_, i) => i !== idx),
                          },
                        }))
                      }
                      className="p-1.5 rounded bg-red-950/60 hover:bg-red-900 text-red-300 cursor-pointer"
                      aria-label="Remove slide"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FAQ EDITOR */}
        {activeSection === 'faq' && draft.faq && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Section Eyebrow</span>
                <input
                  type="text"
                  value={draft.faq.kicker}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, faq: { ...p.faq!, kicker: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400 font-bold">Subtitle</span>
                <input
                  type="text"
                  value={draft.faq.subtitle}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, faq: { ...p.faq!, subtitle: e.target.value } }))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-950 border border-slate-800 text-white"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-slate-400 font-bold">Heading (use Enter for line break)</span>
              <textarea
                rows={2}
                value={draft.faq.title}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, faq: { ...p.faq!, title: e.target.value } }))
                }
                className="w-full p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
              />
            </label>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400 font-bold">Questions & Answers ({draft.faq.items.length})</span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      faq: {
                        ...p.faq!,
                        items: [
                          ...p.faq!.items,
                          { id: `faq-${Date.now()}`, question: '', answer: '' },
                        ],
                      },
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add FAQ
                </button>
              </div>
              {draft.faq.items.map((item, idx) => (
                <div key={item.id || idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-500 w-6 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      placeholder="Question"
                      value={item.question}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          faq: {
                            ...p.faq!,
                            items: p.faq!.items.map((it, i) =>
                              i === idx ? { ...it, question: e.target.value } : it
                            ),
                          },
                        }))
                      }
                      className="flex-1 h-8 px-2.5 rounded bg-slate-900 border border-slate-800 text-white font-bold"
                    />
                    {draft.faq!.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            faq: {
                              ...p.faq!,
                              items: p.faq!.items.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                        className="p-1.5 rounded bg-red-950/60 hover:bg-red-900 text-red-300 cursor-pointer shrink-0"
                        aria-label={`Delete FAQ ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Answer"
                    value={item.answer}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        faq: {
                          ...p.faq!,
                          items: p.faq!.items.map((it, i) =>
                            i === idx ? { ...it, answer: e.target.value } : it
                          ),
                        },
                      }))
                    }
                    className="w-full p-2 rounded bg-slate-900 border border-slate-800 text-slate-200"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-red-950/70 border border-red-700/60 text-red-200 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setActiveSection(null)}
            className="px-4 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || !!uploadingKey}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-5 h-9 rounded-lg bg-red-600 hover:bg-red-500 text-white font-black uppercase tracking-wider cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

