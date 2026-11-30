import React, { lazy, Suspense, useEffect, useState } from 'react';
import type { CheckoutPayload } from '../utils/cartStore';

const Cart = lazy(() => import('./CartAndOrderModal'));

export default function CartHost() {
  const [intent, setIntent] = useState<{ checkout?: CheckoutPayload } | null>(null);
  useEffect(() => {
    const openCart = () => setIntent({});
    const checkout = (event: Event) => setIntent({ checkout: (event as CustomEvent<CheckoutPayload>).detail });
    window.addEventListener('tyrelink:open-cart', openCart);
    window.addEventListener('tyrelink:open-checkout', checkout);
    return () => {
      window.removeEventListener('tyrelink:open-cart', openCart);
      window.removeEventListener('tyrelink:open-checkout', checkout);
    };
  }, []);
  return intent && <Suspense fallback={null}><Cart intent={intent} /></Suspense>;
}
