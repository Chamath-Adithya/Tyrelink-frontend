import React, { useState, useEffect } from 'react';
import { X, Save, Upload, Plus, Trash2, Image as ImageIcon } from 'lucide-react';
import {
  getLiveHomeSections,
  saveLiveHomeSections,
  syncHomeSectionsFromApi,
} from '../../utils/adminStore';
import { compressProductImageFile } from '../../utils/imageCompress';
import type { HomeSectionsConfig } from '../../types';

type SectionKey = 'accessories' | 'batteries' | 'featured';

export default function HomeSectionsInlineEditor() {
  const [activeSection, setActiveSection] = useState<SectionKey | null>(null);
  const [draft, setDraft] = useState<HomeSectionsConfig>(() => getLiveHomeSections());
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const sec = (e as CustomEvent<{ section?: SectionKey }>)?.detail?.section;
      if (!sec) return;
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
    onDone: (dataUrl: string) => void
  ) => {
    if (!file) return;
    setUploadingKey(key);
    try {
      const res = await compressProductImageFile(file, { maxDimension: 720, maxBytes: 70 * 1024 });
      onDone(res.dataUrl);
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    await saveLiveHomeSections(draft);
    setSaving(false);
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
            disabled={saving}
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

