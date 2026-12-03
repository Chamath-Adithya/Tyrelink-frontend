import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import products from '@catalog/products';
import type { Product } from '../types';
import { fetchProducts } from '../services/productService';
import { ADMIN_EVENT_PRODUCTS } from '../utils/adminStore';
import { buildProductSearchIndex } from '../utils/productSearch';

export default function SearchBar({ mobile = false }: { mobile?: boolean }) {
  const prefix = mobile ? 'mobile-search' : 'store-search';
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [catalog, setCatalog] = useState(products as unknown as Product[]);
  const shell = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const index = useMemo(() => buildProductSearchIndex(catalog), [catalog]);
  const term = query.trim();
  const brand = useMemo(() => mobile && term.length >= 2
    ? catalog.find(p => p.brand?.toLowerCase() === term.toLowerCase())?.brand
    : undefined, [catalog, mobile, term]);
  const results = useMemo(() => brand
    ? catalog.filter(p => p.brand?.toLowerCase() === brand.toLowerCase()).slice(0, 5)
    : index.search(term, 5), [catalog, brand, index, term]);
  const expanded = open && term.length >= 2;
  const selected = expanded && active >= 0 ? results[active] : undefined;
  const shopUrl = '/shop/?' + new URLSearchParams(brand ? { brand } : { q: term });

  // Load current stock once someone uses search. The built catalogue is available immediately.
  const [used, setUsed] = useState(false);
  useEffect(() => {
    if (!used) return;
    let mounted = true;
    fetchProducts().then(({ products }) => { if (mounted) setCatalog(products); });
    const update = (event: Event) => {
      const list = (event as CustomEvent<Product[]>).detail;
      if (Array.isArray(list)) setCatalog(list);
    };
    window.addEventListener(ADMIN_EVENT_PRODUCTS, update);
    return () => { mounted = false; window.removeEventListener(ADMIN_EVENT_PRODUCTS, update); };
  }, [used]);

  useEffect(() => {
    const outside = (event: Event) => {
      if (event.target instanceof Node && !shell.current?.contains(event.target)) setOpen(false);
    };
    const shortcut = (event: KeyboardEvent) => {
      if (!mobile && !window.matchMedia('(max-width:1023px)').matches && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('[aria-modal="true"]')) {
        event.preventDefault();
        input.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', shortcut);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', shortcut);
    };
  }, [mobile]);

  return (
    <div ref={shell} className="search-shell relative w-full">
      <form role="search" action="/shop/" method="get" className="relative flex items-center"
        onSubmit={(event) => {
          if (selected) { event.preventDefault(); window.location.assign(`/product/${selected.slug}/`); }
          else if (brand) { event.preventDefault(); window.location.assign(shopUrl); }
        }}>
        <button type="submit" aria-label="Search the shop" className="absolute left-0 grid h-11 w-11 place-items-center text-slate-600">
          <Search size={17} aria-hidden="true" />
        </button>
        <input ref={input} role="combobox" name="q" type="search" enterKeyHint="search" autoComplete="off"
          aria-label="Search tyres, sizes, brands and tools" aria-expanded={expanded} aria-autocomplete="list"
          aria-controls={expanded ? prefix + '-options' : undefined}
          aria-activedescendant={selected ? `${prefix}-option-${active}` : undefined}
          placeholder="Search tyres, sizes or tools" value={query}
          className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-11 text-sm text-slate-900 placeholder:text-slate-500 focus:bg-white"
          onFocus={() => { setUsed(true); setOpen(true); }}
          onChange={(event) => { setQuery(event.target.value); setActive(-1); setOpen(true); }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') { setOpen(false); setActive(-1); return; }
            if (term.length < 2 || !results.length || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
            event.preventDefault();
            setOpen(true);
            setActive(previous => event.key === 'ArrowDown' ? (previous + 1) % results.length : (previous <= 0 ? results.length : previous) - 1);
          }}
        />
        {query && <button type="button" aria-label="Clear search" className="absolute right-0 grid h-11 w-11 place-items-center text-slate-600"
          onClick={() => { setQuery(''); setActive(-1); setOpen(false); input.current?.focus(); }}><X size={16} /></button>}
      </form>
      {expanded && <div className="search-results absolute inset-x-0 top-full z-50 mt-1.5 max-h-[55dvh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-lg"
        onKeyDown={(event) => { if (event.key === 'Escape') { input.current?.focus(); setOpen(false); setActive(-1); } }}>
        <ul id={prefix + '-options'} role="listbox" aria-label="Matching products">
          {results.map((p, i) => <li key={p.id} role="option" id={`${prefix}-option-${i}`} aria-selected={selected === p}
            className={selected === p ? 'rounded-lg bg-red-50' : ''}>
            <a href={`/product/${p.slug}/`} tabIndex={-1} className="search-result flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-red-50">
              <img src={p.featuredImage} alt="" width="40" height="40" className="h-10 w-10 shrink-0 rounded-lg bg-slate-50 object-contain" />
              <span className="min-w-0"><strong className="block text-sm leading-snug text-slate-900">{p.title}</strong><small className="text-slate-600">{p.brand}</small></span>
            </a>
          </li>)}
        </ul>
        {results.length === 0 && <p role="status" className="px-3 py-3 text-sm text-slate-600">No matching products. Try a tyre size or brand.</p>}
        <a href={shopUrl} className="flex min-h-11 items-center justify-between gap-2 border-t border-slate-100 px-3 text-sm font-bold text-red-700">Search the full catalogue <ArrowUpRight size={15} /></a>
      </div>}
    </div>
  );
}
