import React, { useState, useEffect } from 'react';
import { request } from '../services/apiClient';
import { Play, Pencil, Plus, Trash2, Save, X, Video } from 'lucide-react';
import {
  getLiveProducts,
  ADMIN_EVENT_PRODUCTS,
  getAdminSession,
  subscribeAdmin,
  saveSingleProduct,
  extractYouTubeId,
} from '../utils/adminStore';

interface ProductVideoReviewProps {
  productId?: string;
  productTitle: string;
  youtubeId?: string | null;
  sampleYoutubeId?: string;
}

export default function ProductVideoReview({
  productId,
  productTitle,
  youtubeId: initialYoutubeId,
  sampleYoutubeId,
}: ProductVideoReviewProps) {
  const [activeYoutubeId, setActiveYoutubeId] = useState<string | null>(initialYoutubeId || null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [isAdminEdit, setIsAdminEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [videoInput, setVideoInput] = useState('');
  const [videoError, setVideoError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const syncAuth = () => {
      const s = getAdminSession();
      setIsAdminEdit(Boolean(s && s.editMode));
    };
    syncAuth();
    const unsub = subscribeAdmin((s) => setIsAdminEdit(Boolean(s && s.editMode)));
    return () => unsub();
  }, []);

  // Sync with live products store (localStorage & live updates from ProductEditorModal)
  useEffect(() => {
    const syncLiveId = () => {
      if (productId && typeof window !== 'undefined') {
        const liveList = getLiveProducts();
        const current = liveList.find((p) => p.id === productId || p.slug === productId);
        if (current && current.youtubeReviewId !== undefined) {
          setActiveYoutubeId(current.youtubeReviewId || null);
        }
      }
    };

    syncLiveId();

    const handleUpdate = (e: any) => {
      if (productId && Array.isArray(e.detail)) {
        const current = e.detail.find((p: any) => p.id === productId || p.slug === productId);
        if (current) {
          setActiveYoutubeId(current.youtubeReviewId || null);
        }
      }
    };

    window.addEventListener(ADMIN_EVENT_PRODUCTS, handleUpdate);
    return () => window.removeEventListener(ADMIN_EVENT_PRODUCTS, handleUpdate);
  }, [productId]);

  useEffect(() => {
    setIsPlaying(false);
    setImgError(false);
  }, [activeYoutubeId]);

  useEffect(() => {
    let active = true;
    if (productId) {
      request<{ youtubeReviewId?: string }>(`/v1/products/${encodeURIComponent(productId)}`)
        .then((res) => {
          const prod = (res as any)?.data?.data || res?.data || res;
          if (active && prod?.youtubeReviewId !== undefined) setActiveYoutubeId(prod.youtubeReviewId || null);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [productId]);

  async function saveVideo(newRaw: string) {
    if (!productId) return;
    const trimmed = newRaw.trim();
    const clean = trimmed ? extractYouTubeId(trimmed) : '';
    if (trimmed && !/^[A-Za-z0-9_-]{11}$/.test(clean)) {
      setVideoError('Please enter a valid YouTube URL or 11-character video ID.');
      return;
    }
    setVideoError('');
    setSaving(true);
    const target = getLiveProducts().find((p) => p.id === productId || p.slug === productId);
    if (target) {
      await saveSingleProduct({ ...target, youtubeReviewId: clean }, false);
    }
    setActiveYoutubeId(clean || null);
    setSaving(false);
    setEditing(false);
  }

  const raw = activeYoutubeId?.trim() || sampleYoutubeId || '';
  const isSample = !activeYoutubeId || activeYoutubeId === 'kLktn4tgFp4';
  const cleanId = /^[A-Za-z0-9_-]{11}$/.test(raw)
    ? raw
    : raw.match(/(?:v=|youtu.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/)?.[1] || '';
  const hasValidVideo = /^[A-Za-z0-9_-]{11}$/.test(cleanId);

  if (!hasValidVideo && !editing) {
    if (!isAdminEdit) return null;
    return (
      <div className="my-4 p-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-between gap-3">
        <span className="text-xs text-slate-600 font-medium flex items-center gap-2">
          <Video className="w-4 h-4 text-red-500" />
          <span>No YouTube video added for this product (hidden from customers).</span>
        </span>
        <button
          type="button"
          onClick={() => {
            setVideoInput('');
            setEditing(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-[#e31b23] text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Video</span>
        </button>
      </div>
    );
  }

  // High-Res WebP thumbnail with fallback for low networks
  const primaryThumb = `https://i.ytimg.com/vi_webp/${cleanId}/maxresdefault.webp`;
  const fallbackThumb = `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`;
  const embedUrl = `https://www.youtube-nocookie.com/embed/${cleanId}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;

  return (
    <div className="pt-3 sm:pt-5 w-full space-y-2.5">
      <div className="flex items-center justify-between px-1 gap-2">
        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 font-display uppercase tracking-wider">
          <span className="w-2 h-2 rounded-full bg-[#ed1c24] animate-pulse"></span>
          {isSample ? (cleanId === 'kLktn4tgFp4' ? 'Meet TyreLink · Sample video' : 'Tyre buying guide · Sample video') : 'A closer look'}
        </span>
        <div className="flex items-center gap-2">
          {isAdminEdit && !editing && (
            <>
              <button
                type="button"
                onClick={() => {
                  setVideoInput(activeYoutubeId || '');
                  setEditing(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-[#e31b23] text-white text-[11px] font-bold cursor-pointer"
                title="Edit Video"
              >
                <Pencil className="w-3 h-3" />
                <span>Edit Video</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Remove this product video?')) saveVideo('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600/15 hover:bg-red-600/25 text-red-600 text-[11px] font-bold cursor-pointer"
                title="Remove Video"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete</span>
              </button>
            </>
          )}
          {!isAdminEdit && (
            <span className="text-[11px] font-medium text-slate-400">{isSample ? 'General guide' : 'Product video'}</span>
          )}
        </div>
      </div>

      {editing && (
        <div className="p-4 rounded-2xl bg-slate-950 text-white border border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={videoInput}
              onChange={(e) => {
                setVideoInput(e.target.value);
                if (videoError) setVideoError('');
              }}
              placeholder="Paste YouTube URL or 11-char ID (e.g. https://youtu.be/...)"
              className="flex-1 min-w-[220px] h-9 px-3 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white font-mono"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => saveVideo(videoInput)}
              className="inline-flex items-center gap-1 px-3.5 h-9 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setVideoError('');
                setEditing(false);
              }}
              className="inline-flex items-center gap-1 px-3 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
          </div>
          {videoError && <p className="text-[11px] text-red-400 font-semibold">{videoError}</p>}
        </div>
      )}

      {hasValidVideo && (
        <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-slate-950 shadow-[0_12px_36px_-6px_rgba(0,0,0,0.12),0_2px_10px_-2px_rgba(0,0,0,0.06)] border border-slate-800 group select-none">
        {isPlaying ? (
          /* Active YouTube Responsive Iframe */
          <iframe
            src={embedUrl}
            title={isSample ? "Sample video" : `${productTitle} product video`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="w-full h-full border-0 animate-in fade-in duration-300"
          />
        ) : (
          /* Ultra-Optimized Clean Lite-Embed Poster Stage */
          <div 
            onClick={() => setIsPlaying(true)}
            className="relative w-full h-full cursor-pointer"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {if(e.key === 'Enter' || e.key === ' '){e.preventDefault();setIsPlaying(true)}}}
            aria-label={isSample ? "Play sample video" : `Play ${productTitle} product video`}
          >
            {/* YouTube WebP Optimized Poster Image */}
            <img
              src={imgError ? fallbackThumb : primaryThumb}
              onError={() => setImgError(true)}
              alt={`${productTitle} Video Review Thumbnail`}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 opacity-95"
            />

            {/* Subtle Ambient Dark Gradient Scrim */}
            <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors duration-300 pointer-events-none" />

            {/* Center YouTube Play Button (Matte Finish) */}
            <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-red-600 group-hover:bg-red-500 text-white flex items-center justify-center shadow-xl group-hover:scale-110 active:scale-95 transition-all duration-300">
                <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-current ml-1" />
              </div>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
