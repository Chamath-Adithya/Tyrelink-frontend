import type { APIRoute } from 'astro';
import categories from '@catalog/categories';
import { pageUrl } from '../utils/publicUrl';
import { business } from '../data/business';
export const GET: APIRoute = ({ site }) => {
  const origin = site?.origin || business.siteUrl;
  const pages = [['Shop', '/shop', 'Browse tyres, wheels and garage equipment.'],
    ['Tyre finder and comparison', '/tools', 'Find sizes and compare specifications.'],
    ['Buying questions', '/faq', 'Check fitment, ordering, delivery and payment.'],
    ['About TyreLink', '/about', 'Read the business history.'],
    ['Contact and collection', '/contact', 'Find the Walasmulla address and contact details.']];
  const links = pages.map(([label, path, detail]) => `- [${label}](${pageUrl(path, origin)}): ${detail}`);
  const catalog = categories.map(c => `- [${c.name}](${pageUrl('/category/' + c.id, origin)})`);
  return new Response(`# ${business.name}

> Tyres, wheels and workshop equipment from ${business.locality}, Sri Lanka.

## Business

${business.legalName}  
${business.address}  
Phone: ${business.phone}  
Email: ${business.email}  
Hours: ${business.openingHours}

## Buying guidance

${links.join('\n')}

## Catalog

${catalog.join('\n')}
- [Sitemap](${origin}/sitemap.xml): All public pages and individual product specifications.

Customers can send an enquiry without opening an account. Catalog prices are indicative. Contact the team to confirm current stock, fitment, the manufacture date, delivery and the final total before paying.
`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
