import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { saveAdminSession } from '../../utils/adminStore';
import { loginAdmin, logoutAdmin, restoreAdminSession } from '../../services/authService';

export default function AdminGatewayForm() {
  const [signedIn, setSignedIn] = useState(false);
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let mounted = true;
    restoreAdminSession(true).then(valid => { if (mounted) setSignedIn(valid); });
    return () => { mounted = false; };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const result = await loginAdmin(password);
    if (result.success) {
      saveAdminSession({ username: 'admin', loginTime: Date.now(), editMode: true });
      window.location.assign('/merchant/');
    } else {
      setError(result.error || 'Check your password and try again.');
      setBusy(false);
    }
  }

  return <section className="mx-auto my-10 max-w-md sm:my-16">
    <a href="/" className="tl-text-link">← Back to the store</a>
    <div className="tl-panel mt-2">
      <h1 className="text-3xl font-extrabold">{signedIn ? 'Merchant access' : 'Merchant sign-in'}</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-600">{signedIn ? 'Your store session is active.' : 'Use your store password to manage products, enquiries and reviews.'}</p>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {signedIn ? <div className="mt-6 grid gap-2">
        <a href="/merchant/" className="tl-button">Open merchant workspace</a>
        <a href="/?admin_mode=active" className="tl-button-secondary">Edit the storefront</a>
        <button type="button" className="tl-text-link" onClick={async () => {
          try { await logoutAdmin(); setSignedIn(false); setPassword(''); setError(''); }
          catch { setError('The server could not confirm sign-out. Try again.'); }
        }}>Sign out</button>
      </div> : <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-bold" htmlFor="merchant-password">Store password</label>
        <div className="relative">
          <input id="merchant-password" name="password" type={visible ? 'text' : 'password'} required autoComplete="current-password"
            value={password} onChange={event => setPassword(event.target.value)} className="h-12 w-full rounded-xl border border-slate-300 px-3 pr-12 text-base" />
          <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}
            onClick={() => setVisible(!visible)} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-slate-600">
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <button className="tl-button w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>}
    </div>
  </section>;
}
