import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Astro emits a small inline hydration runtime. Authorize its exact bytes per HTML page.
export function staticSecurity(site, apiBase) {
  const apiOrigin = new URL(apiBase || '/api', site).origin;
  async function apply(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) { await apply(path); continue; }
      if (!entry.name.endsWith('.html')) continue;
      const html = await readFile(path, 'utf8');
      const hashes = new Set();
      for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (/\bsrc\s*=/i.test(attrs) || !body) continue;
        hashes.add("'sha256-" + createHash('sha256').update(body.replace(/\r\n?/g, '\n')).digest('base64') + "'");
      }
      const policy = [
        "default-src 'self'", "base-uri 'self'", "object-src 'none'", "form-action 'self'",
        `script-src 'self' https://static.cloudflareinsights.com 'sha256-xtlOjUGBJXc02wPs1QJQXcAJj8f3Snoav02l4Ul6KvE=' 'sha256-ZtRPrTkfyRiahBJXr/bpeo6vaf5J+vzj8A3cJ/lF+Ac=' 'sha256-D1JscJtv0BgYCQzHQuaJC0J8nEY3Hhb433SucShp9qA=' 'sha256-Kyy4AiVrQMFhbX5X7N5523bVsBgAQCwoDdFbnn81yr8=' 'sha256-Azp7wvsjBUyQPxLH3+ng9I9078yIzDOJDz2Q9CwgK50=' 'sha256-y2MlEFEf1gBl6atPFiO9vy9drwkzJdAIKeoF387rYa4=' 'sha256-kAiI5kRFSCU2XRHUlJ4eh29wd9s9+fCvoJAumuPIvl4=' 'sha256-MYPL0CXbpcYmBjnEiqrd7q3SjEoymTh+F+6V4oSIBaM=' ${[...hashes].join(' ')}`, "script-src-attr 'none'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' https: data: blob:", "media-src 'self'", "frame-src https://www.youtube-nocookie.com https://maps.google.com https://www.google.com",
        `connect-src 'self' https://cloudflareinsights.com${apiOrigin === new URL(site).origin ? '' : ' ' + apiOrigin}`, "worker-src 'self'",
      ].join('; ');
      await writeFile(path, html.replace(/<head(\s[^>]*)?>/i, match =>
        match + '<meta http-equiv="Content-Security-Policy" content="' + policy + '">'));
    }
  }
  return { name: 'tyrelink-static-security', hooks: { 'astro:build:done': ({ dir }) => apply(fileURLToPath(dir)) } };
}
