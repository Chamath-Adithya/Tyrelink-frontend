import React, { lazy, Suspense, useEffect, useState } from 'react';
import { restoreAdminSession, subscribeAdmin } from '../../services/authService';

const Workspace = lazy(() => import('./MerchantWorkspace'));
const Toolbar = lazy(() => import('./AdminControlBar'));
const HomeEditor = lazy(() => import('./HomeSectionsInlineEditor'));

export default function MerchantGate({ workspace = false, home = false }) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    const unsub = subscribeAdmin(s => setAllowed(Boolean(s)));
    const wantsEdit = new URLSearchParams(location.search).get('admin_mode') === 'active';
    restoreAdminSession(workspace || wantsEdit).then(valid => {
      if (!active) return;
      setAllowed(valid);
      if (wantsEdit && !valid) location.replace('/admin/');
    });
    return () => { active = false; unsub(); };
  }, [workspace]);
  if (!allowed) {
    if (!workspace) return null;
    return <section className="merchant-entry tl-container tl-section"><h1 className="text-3xl font-bold">Merchant workspace</h1>
      {allowed === null ? <p role="status">Checking your session…</p> : <a className="tl-button" href="/admin/">Sign in to manage the store</a>}
    </section>;
  }
  return <Suspense fallback={null}>{workspace ? <Workspace /> : <><Toolbar /><HomeEditor /></>}</Suspense>;
}
