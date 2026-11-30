import { readFile } from 'node:fs/promises';

const files = {
  products: new URL('../src/data/products.json', import.meta.url),
  categories: new URL('../src/data/categories.json', import.meta.url),
};

// Use a single published snapshot for prerendered routes, metadata and client hydration.
export function catalogPlugin(apiBase) {
  let snapshot;
  async function readCatalog() {
    const read = async (name) => JSON.parse(await readFile(files[name], 'utf8'));
    const fetchList = async (name) => {
      const response = await fetch(apiBase.replace(/\/$/, '') + '/v1/' + name, {
        headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`Catalog build failed for ${name} (HTTP ${response.status})`);
      const { data } = await response.json();
      if (!Array.isArray(data)) throw new Error(`Expected a catalog array for ${name}`);
      return data;
    };
    const [rows, taxonomy] = await Promise.all(['products', 'categories'].map(apiBase ? fetchList : read));
    // Deployments that have yet to configure taxonomy use the storefront's built-in categories.
    const categories = taxonomy.length ? taxonomy : await read('categories');
    const products = rows.filter(p => p.published !== false).map(p => ({ ...p, title: p.title || p.name }));
    const slugs = new Set();
    const categoryIds = new Set();
    for (const category of categories) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category.id) || categoryIds.has(category.id)) {
        throw new Error('Invalid or duplicate category route in catalog');
      }
      categoryIds.add(category.id);
    }
    for (const product of products) {
      if (!product.id || !product.title || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug) ||
          !categoryIds.has(product.category) || slugs.has(product.slug) || !Number.isFinite(product.price)) {
        throw new Error(`Invalid product or duplicate route in catalog: ${product.id}`);
      }
      slugs.add(product.slug);
    }
    return { products, categories };
  }
  return {
    name: 'tyrelink-public-catalog',
    resolveId(id) {
      if (id === '@catalog/products' || id === '@catalog/categories') return '\0' + id;
    },
    async load(id) {
      if (!id.startsWith('\0@catalog/')) return;
      snapshot ??= readCatalog();
      const data = (await snapshot)[id.slice('\0@catalog/'.length)];
      return 'export default ' + JSON.stringify(data).replace(/</g, '\\u003c');
    },
    watchChange(id) {
      if (Object.values(files).some(file => file.pathname === id)) snapshot = undefined;
    },
  };
}
