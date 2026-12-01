import Fuse from 'fuse.js';
import type { Product } from '../types';

export function normalizeTyreCode(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(\d)r(?=\d{2})/g, '$1');
}

const tyreSize = /\b\d{2,3}\s*\/\s*\d{2}\s*[-r ]?\s*\d{2}(?:c|lt)?\b/i;
const fullSizeQuery = /^\d{2,3}\s*[ /-]?\s*\d{2}\s*[-r ]?\s*\d{2}(?:c|lt)?$/i;

export function buildProductSearchIndex(products: Product[]) {
  const prepared = products.map(product => {
    const size = product.specs?.Size || product.title.match(tyreSize)?.[0] || '';
    const text = [product.title, product.sinhalaTitle, product.brand, size, product.category, product.sku, product.shortDescription].join(' ').toLowerCase();
    return { product, text, size: normalizeTyreCode(size) };
  });
  const fuse = new Fuse(products, {
    keys: ['title', 'sinhalaTitle', 'brand', 'sku', 'category', 'shortDescription'],
    threshold: .35, ignoreLocation: true, minMatchCharLength: 2,
  });
  return {
    search(query: string, limit = 6): Product[] {
      const term = query.trim().toLowerCase();
      if (!term) return [];
      if (fullSizeQuery.test(term)) {
        const size = normalizeTyreCode(term);
        return prepared.filter(item => item.size === size).slice(0, limit).map(item => item.product);
      }
      const matches = new Set(prepared.filter(item => item.text.includes(term)).map(item => item.product));
      if (term.length > 1 && matches.size < limit) {
        for (const { item } of fuse.search(term)) matches.add(item);
      }
      return [...matches].slice(0, limit);
    },
  };
}
