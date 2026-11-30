import type { Product, ProductFAQ } from '../types';

const WORKSHOP_CATEGORIES = new Set(['garage-equipment', 'garage-tools', 'wheels']);

export function getDefaultProductFaqs(product: Pick<Product, 'title' | 'category'>): ProductFAQ[] {
  if (WORKSHOP_CATEGORIES.has(product.category)) {
    return [
      {
        question: `How can I confirm ${product.title} suits my workshop or vehicle?`,
        answer:
          'Check the technical specifications listed above against your workshop or rim requirements, or send a photo to our team on WhatsApp to confirm compatibility before ordering.',
      },
      {
        question: 'Can I pay in instalments?',
        answer:
          'Koko and Payzy instalment options are shown alongside the price where eligible. Confirm your preferred payment method with our team when placing your order.',
      },
      {
        question: 'How do I confirm delivery charges and dispatch timing?',
        answer:
          'Send us the product, quantity and delivery town. Our Walasmulla team can confirm the delivery charge and dispatch timing before payment.',
      },
    ];
  }

  return [
    {
      question: `Will ${product.title} fit my vehicle?`,
      answer:
        'Check the listed size and load/speed specifications against your vehicle requirements, or send our team a photo of your current tyre sidewall on WhatsApp to confirm fitment before ordering.',
    },
    {
      question: 'Can I pay in instalments?',
      answer:
        'Koko and Payzy options are shown with the price. Provider eligibility and terms apply; confirm the available payment option when placing your order.',
    },
    {
      question: 'How do I confirm delivery and manufacture date?',
      answer:
        'Send your delivery town and the tyre size to TyreLink. Ask the team to confirm the delivery charge, stock and DOT manufacture date for the available batch before paying.',
    },
  ];
}

export function resolveProductFaqs(product: Pick<Product, 'title' | 'category' | 'faqs'>): ProductFAQ[] {
  if (Array.isArray(product.faqs) && product.faqs.length > 0) {
    return product.faqs
      .map((f) => ({
        question: String(f?.question || '').trim(),
        answer: String(f?.answer || '').trim(),
      }))
      .filter((f) => f.question.length > 0 && f.answer.length > 0);
  }
  return Array.isArray(product.faqs) ? [] : getDefaultProductFaqs(product);
}

