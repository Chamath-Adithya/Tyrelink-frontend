import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, Truck, Send, AlertCircle, Phone, MapPin, User, CreditCard } from 'lucide-react';
import StoreDialog from './StoreDialog';
import { submitOrderLead } from '../services/leadService';
import { getFlatDeliveryRate } from '../services/customerService';
import {
  getLivePaymentMethods,
  subscribePaymentMethods,
  isPaymentMethodEnabled,
  getLivePricingConfig,
  subscribePricingConfig,
} from '../utils/adminStore';
import type { PaymentMethodInfo, StorePricingConfig } from '../types';

interface QuickOrderModalProps {
  productId: string;
  productTitle: string;
  price: number;
  featuredImage?: string;
  selectedUpgrades?: string[];
  isOpen: boolean;
  onClose: () => void;
  whatsappNumber?: string;
}

export default function QuickOrderModal({
  productId,
  productTitle,
  price,
  featuredImage,
  selectedUpgrades = [],
  isOpen,
  onClose,
  whatsappNumber = '94712500420'
}: QuickOrderModalProps) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone1, setPhone1] = useState('');
  const [phone2, setPhone2] = useState('');
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodInfo[]>(() => getLivePaymentMethods());
  const [pricingConfig, setPricingConfig] = useState<StorePricingConfig>(() => getLivePricingConfig());
  const [whatsAppConfirmed, setWhatsAppConfirmed] = useState(false);
  useEffect(() => {
    setPaymentMethods(getLivePaymentMethods());
    setPricingConfig(getLivePricingConfig());
    const unsubPm = subscribePaymentMethods(setPaymentMethods);
    const unsubPr = subscribePricingConfig(setPricingConfig);
    return () => {
      unsubPm();
      unsubPr();
    };
  }, []);
  const codEnabled = isPaymentMethodEnabled(paymentMethods, 'cod');
  const otherEnabledMethods = paymentMethods.filter((m) => m.enabled && m.id !== 'cod');
  const [paymentMethod, setPaymentMethod] = useState<string>(() => (isPaymentMethodEnabled(getLivePaymentMethods(), 'cod') ? 'Cash on Delivery' : 'Bank Transfer'));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [handoff, setHandoff] = useState<{ url: string; saved: boolean } | null>(null);

  useEffect(() => { if (!isOpen) setHandoff(null); }, [isOpen]);

  if (!isOpen) return null;

  const validatePhone = (num: string) => {
    const cleaned = num.replace(/\D/g, '');
    return cleaned.length >= 9 && cleaned.length <= 11;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Validation
    if (!name.trim()) {
      setErrorMessage('Please enter your full name (කරුණාකර ඔබගේ සම්පූර්ණ නම ඇතුළත් කරන්න).');
      return;
    }
    if (!address.trim()) {
      setErrorMessage('Please enter your delivery address & city (භාණ්ඩය ලැබිය යුතු ලිපිනය ඇතුළත් කරන්න).');
      return;
    }
    if (!validatePhone(phone1)) {
      setErrorMessage('Please enter a valid 10-digit phone number (වලංගු දුරකථන අංකයක් ඇතුළත් කරන්න, උදා: 0771234567).');
      return;
    }

    setIsSubmitting(true);
    const orderRef = `TL-${crypto.randomUUID()}`;
    const flat = await getFlatDeliveryRate().catch(() => ({ town: 'Islandwide', fee: 450, estimate: '' }));
    const courierFee = flat.fee;
    const grandTotal = price + courierFee;

    let result: Awaited<ReturnType<typeof submitOrderLead>>;
    try {
      result = await submitOrderLead({
        orderRef,
        customerName: name.trim(),
        address: address.trim(),
        phone1: phone1.trim(),
        phone2: phone2.trim() || undefined,
        paymentMethod,
        items: [{ id: productId, title: productTitle, price, quantity: 1, image: featuredImage, selectedUpgrades }],
        subtotal: price,
        courierCharge: courierFee,
        grandTotal,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Please check your order and try again.');
      setIsSubmitting(false);
      return;
    }

    // 3. Format clean WhatsApp Message
    const upgradesText = selectedUpgrades.length > 0
      ? `\n*Selected Upgrades:* ${selectedUpgrades.join(', ')}`
      : '';

    const { saved, quote } = result;
    const message = `*TyreLink order enquiry*
----------------------------------------
*Product:* ${quote.items[0].title}${upgradesText}
*Subtotal:* Rs. ${quote.subtotal.toLocaleString('en-US')}
*Delivery estimate:* Rs. ${quote.courierCharge.toLocaleString('en-US')}
*Estimated total:* Rs. ${quote.grandTotal.toLocaleString('en-US')}
*Order Ref:* #${orderRef}

*Customer Name:* ${name}
*Delivery Address:* ${address}
*Primary Mobile:* ${phone1}
${phone2 ? `*Alternative Mobile:* ${phone2}\n` : ''}*Payment Method:* ${paymentMethod}
----------------------------------------
කරුණාකර මගේ මෙම ඇණවුම ඉක්මනින් dispatch කර එවන්න. ස්තූතියි!`;

    const waUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;

    setHandoff({ url: waUrl, saved });
    setIsSubmitting(false);
  };

  return (
    <StoreDialog titleId="quick-enquiry-title" onDismiss={onClose}>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-lg rounded-xl bg-white/95 backdrop-blur-2xl p-6 sm:p-8 shadow-2xl border border-white/80 max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Bar */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            {featuredImage && (
              <img
                src={featuredImage}
                alt={productTitle}
                className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            )}
            <div>
              <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-100 text-brand-700">
                    Product enquiry
                  </span>

              </div>
              <h3 id="quick-enquiry-title" className="text-sm sm:text-base font-bold text-slate-900 mt-1 line-clamp-1">
                {productTitle}
              </h3>
              <p className="text-xs font-black text-brand-600">
                Rs. {price.toLocaleString('en-US')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMessage && (
          <div role="alert" className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
            <span>{errorMessage}</span>
          </div>
        )}

        {handoff ? (
          <div className="py-12 text-center space-y-3">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto animate-bounce">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <h4 className="text-lg font-bold">Your enquiry is ready</h4>
            <p className="text-sm text-slate-600" role="status">{handoff.saved ? 'Enquiry saved. Send your message to confirm price and availability with TyreLink.' : 'The store server is unavailable. Send your enquiry directly to TyreLink on WhatsApp.'}</p>
                    <a className="tl-button" href={handoff.url} target="_blank" rel="noopener noreferrer" onClick={() => { setHandoff(null); onClose(); }}>Continue to WhatsApp</a>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="quick-name" className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>Full Name (සම්පූර්ණ නම)</span>
                <span className="text-red-500">*</span>
              </label>
              <input id="quick-name" name="name" autoComplete="name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Kasun Chamara / කසුන් චාමර"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition-all"
              />
            </div>

            <div>
              <label htmlFor="quick-address" className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                <span>Delivery Address & City (භාණ්ඩය ලැබිය යුතු ලිපිනය සහ නගරය)</span>
                <span className="text-red-500">*</span>
              </label>
              <textarea id="quick-address" name="address" autoComplete="street-address"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={2}
                placeholder="e.g. No 45, Station Road, Horana"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition-all"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="quick-phone1" className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>Mobile 1 (Main / WhatsApp)</span>
                  <span className="text-red-500">*</span>
                </label>
                <input id="quick-phone1" name="phone1" autoComplete="tel"
                  type="tel"
                  required
                  value={phone1}
                  onChange={(e) => setPhone1(e.target.value)}
                  placeholder="077 123 4567"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition-all"
                />
              </div>
              <div>
                <label htmlFor="quick-phone2" className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>Mobile 2 (Alternative)</span>
                </label>
                <input id="quick-phone2" name="phone2" autoComplete="section-alternate tel"
                  type="tel"
                  value={phone2}
                  onChange={(e) => setPhone2(e.target.value)}
                  placeholder="071 987 6543"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs sm:text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition-all"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1">
                <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                <span>Payment Option (ගෙවීම් ක්‍රමය)</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                  {codEnabled && (
                    <label className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer text-xs font-semibold transition-all ${paymentMethod === 'Cash on Delivery' ? 'border-brand-500 bg-red-50/60 text-brand-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="Cash on Delivery"
                        checked={paymentMethod === 'Cash on Delivery'}
                        onChange={() => setPaymentMethod('Cash on Delivery')}
                        className="text-brand-500 focus:ring-brand-500"
                      />
                      <span>Cash on Delivery</span>
                    </label>
                  )}
                  {otherEnabledMethods.map((pm) => (
                    <label key={pm.id} className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer text-xs font-semibold transition-all ${paymentMethod === pm.name ? 'border-brand-500 bg-red-50/60 text-brand-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={pm.name}
                        checked={paymentMethod === pm.name}
                        onChange={() => setPaymentMethod(pm.name)}
                        className="text-brand-500 focus:ring-brand-500"
                      />
                      {pm.image && <img src={pm.image} alt={pm.name} className="h-3.5 w-auto object-contain shrink-0" />}
                      <span className="truncate">{pm.name}</span>
                    </label>
                  ))}
                  <label className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer text-xs font-semibold transition-all ${paymentMethod === 'Bank Transfer' ? 'border-brand-500 bg-red-50/60 text-brand-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="Bank Transfer"
                      checked={paymentMethod === 'Bank Transfer'}
                      onChange={() => setPaymentMethod('Bank Transfer')}
                      className="text-brand-500 focus:ring-brand-500"
                    />
                    <span>Bank Transfer</span>
                  </label>
              </div>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <Truck className="w-4 h-4 text-brand-500 shrink-0" />
                <span>Islandwide delivery in 1-3 working days. Pay cash when package arrives at your doorstep!</span>
              </div>

              {pricingConfig.requireWhatsAppConfirmAtCheckout && (
                <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 cursor-pointer text-[11px] text-slate-800">
                  <input
                    type="checkbox"
                    required
                    checked={whatsAppConfirmed}
                    onChange={(e) => setWhatsAppConfirmed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-emerald-600 shrink-0"
                  />
                  <span className="font-medium leading-snug">
                    I understand prices may vary rapidly. If not confirmed via WhatsApp beforehand, the final price may change after ordering—you can discuss, modify, or cancel anytime without issue. (භාණ්ඩයේ මිල සීඝ්‍රයෙන් වෙනස් විය හැක. WhatsApp හරහා කලින් තහවුරු කර නොමැති නම් ඇණවුමෙන් පසු මිල වෙනස් විය හැකි අතර, අවශ්‍ය නම් කතා කර වෙනස් කිරීමට හෝ cancel කිරීමට හැකිය.)
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={isSubmitting || (pricingConfig.requireWhatsAppConfirmAtCheckout && !whatsAppConfirmed)}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 py-3.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Saving Lead & Opening WhatsApp...
                  </span>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Confirm Order via WhatsApp (ඇණවුම තහවුරු කරන්න)</span>
                  </>
                )}
              </button>
          </form>
        )}
      </div>
    </div>
    </StoreDialog>
  );
}
