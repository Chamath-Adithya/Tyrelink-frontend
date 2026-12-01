/** Static HTML pages use directory URLs on the production proxy. */
export function pageUrl(path: string, origin: string | URL) {
  const url = new URL(path, origin);
  url.search = '';
  url.hash = '';
  url.pathname = url.pathname.replace(/\/+$/, '') + '/';
  return url.href;
}

export function safeStoreLink(value: unknown) {
  if (typeof value !== 'string') return '/shop/';
  try {
    const url = new URL(value, window.location.origin);
    if (url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === window.location.origin)) return url.href;
  } catch {}
  return '/shop/';
}
