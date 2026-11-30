import type { BrandInfo, CategoryInfo } from '../types';

export function findBrandMeta(brands: BrandInfo[], brandName: string): BrandInfo | undefined {
  const norm = (brandName || '').trim().toLowerCase();
  if (!norm) return undefined;
  return (
    brands.find(
      (b) => b.name.toLowerCase() === norm || b.id.toLowerCase() === norm.replace(/\s+/g, '-')
    ) ||
    (norm === 'tyrelink'
      ? brands.find((b) => b.id === 'tyrelink-pro' || b.name.toLowerCase().includes('tyrelink'))
      : undefined)
  );
}

export function findCategoryMeta(categories: CategoryInfo[], categoryId: string): CategoryInfo | undefined {
  const norm = (categoryId || '').trim().toLowerCase();
  if (!norm) return undefined;
  return categories.find(
    (c) => c.id.toLowerCase() === norm || c.name.toLowerCase() === norm.replace(/-/g, ' ')
  );
}

