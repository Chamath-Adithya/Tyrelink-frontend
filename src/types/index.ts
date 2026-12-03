export type ProductCategory = 
  | 'car-tyres'
  | 'suv-4x4'
  | 'motorcycle'
  | 'commercial'
  | 'wheels'
  | 'garage-tools'
  | 'garage-equipment';

export type ProductCondition = 'brand-new' | 'pre-owned-like-new' | 'open-box';

export interface LaptopUpgradeOption {
  id: string;
  name: string;
  priceDelta: number;
}

export interface LaptopConfig {
  ramOptions?: LaptopUpgradeOption[];
  storageOptions?: LaptopUpgradeOption[];
  purpose: ('study' | 'office' | 'graphic-design' | 'gaming')[];
  display: string;
  batteryLife: string;
  condition: ProductCondition;
}

export interface ProductFAQ {
  question: string;
  answer: string;
}

export interface Product {
  id: string;
  sku?: string;
  published?: boolean;
  slug: string;
  title: string;
  updatedAt?: string;
  priceOnRequest?: boolean;
  sinhalaTitle?: string;
  brand: string;
  category: ProductCategory;
  price: number;
  originalPrice?: number;
  featuredImage: string;
  images: string[];
  inStock: boolean;
  stockCount?: number;
  maxOrderQuantity?: number;
  installmentCount?: number;
  installmentAmount?: number;
  kokoInstallmentCount?: number;
  kokoInstallmentAmount?: number;
  payzyInstallmentCount?: number;
  payzyInstallmentAmount?: number;
  warranty: string;
  isFeatured?: boolean;
  isBestSeller?: boolean;
  isFlashDeal?: boolean;
  flashDealDiscount?: number;
  shortDescription: string;
  sinhalaDescription?: string;
  specs: Record<string, string>;
  faqs?: ProductFAQ[];
  orderNotesSubtitle?: string;
  orderNotes?: Array<{ title: string; body: string; ctaLabel?: string }>;
  videoShortUrl?: string;
  youtubeReviewId?: string;
  rating: number;
  reviewCount: number;
  laptopConfig?: LaptopConfig;
}

export interface CategoryInfo {
  id: ProductCategory | string;
  name: string;
  sinhalaName: string;
  icon: string;
  image?: string;
  description: string;
  itemCount: number;
}

export interface BrandInfo {
  id: string;
  name: string;
  image: string;
  description?: string;
}

export interface PaymentMethodInfo {
  id: string;
  name: string;
  image?: string;
  url?: string;
  badgeText?: string;
  isInstallment: boolean;
  installmentCount?: number;
  description?: string;
  enabled: boolean;
}

export interface StorePricingConfig {
  priceOnRequestMode: 'off' | 'indicative' | 'hidden';
  requireWhatsAppConfirmAtCheckout: boolean;
}

export interface HomeSectionTileItem {
  id: string;
  name: string;
  subtitle?: string;
  image: string;
  url: string;
}

export interface HomeTrustItem {
  id: string;
  title: string;
  description: string;
  image: string;
}

export interface HomeTrustSectionConfig {
  kicker: string;
  titleLine1: string;
  titleLine2: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  items: HomeTrustItem[];
}

export interface HomeWhatsappOrderConfig {
  kicker: string;
  title: string;
  description: string;
  ctaText: string;
  images: string[];
}

export interface AboutApproachItem {
  id: string;
  kicker: string;
  title: string;
  description: string;
  image: string;
}

export interface AboutPageSectionConfig {
  heroImage: string;
  heroBadge: string;
  approachKicker: string;
  approachTitle: string;
  approaches: AboutApproachItem[];
}

export interface ContactGallerySlide {
  image: string;
  caption: string;
}

export interface ContactPageSectionConfig {
  locationTitle: string;
  address: string;
  openingHours: string;
  phones: string[];
  email: string;
  gallery?: ContactGallerySlide[];
}

export interface FaqItemConfig {
  id: string;
  question: string;
  answer: string;
}

export interface HomeFaqSectionConfig {
  kicker: string;
  title: string;
  subtitle: string;
  items: FaqItemConfig[];
}

export interface HomeSectionsConfig {
  accessories: {
    kicker: string;
    title: string;
    description: string;
    ctaText: string;
    ctaUrl: string;
    heroImage: string;
    items: HomeSectionTileItem[];
  };
  batteries: {
    kicker: string;
    title: string;
    description: string;
    ctaText: string;
    ctaUrl: string;
    image: string;
  };
  featured: {
    kicker: string;
    title: string;
    ctaText: string;
    ctaUrl: string;
    items: HomeSectionTileItem[];
  };
  trust?: HomeTrustSectionConfig;
  whatsappOrder?: HomeWhatsappOrderConfig;
  about?: AboutPageSectionConfig;
  contact?: ContactPageSectionConfig;
  faq?: HomeFaqSectionConfig;
}

export interface OrderLead {
  id?: string;
  productId: string;
  productTitle: string;
  price: number;
  selectedUpgrades?: string[];
  customerName: string;
  address: string;
  city?: string;
  phone1: string;
  phone2?: string;
  paymentMethod: 'Cash on Delivery' | 'Bank Transfer' | 'Koko' | 'Mintpay';
  timestamp: string;
  orderRef: string;
  status: 'pending_whatsapp' | 'confirmed' | 'dispatched' | 'delivered';
}

export interface FlashSaleConfig {
  isActive: boolean;
  startTime: string; // ISO string
  endTime: string;   // ISO string
  productIds: string[];
}

export interface TrendingConfig {
  isActive: boolean;
  productIds: string[];
}

export interface CampaignsData {
  flashSale: FlashSaleConfig;
  trending: TrendingConfig;
  trendingProductIds?: string[];
}

export interface AdminSession {
  token?: string;
  username: string;
  loginTime: number;
  editMode: boolean;
}
