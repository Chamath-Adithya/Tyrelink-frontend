export interface GoogleReview {
  initial: string;
  author: string;
  meta: string;
  headline: string;
  quote: string;
  stars: number;
}

export const googleReviewsSummary = {
  rating: '4.8',
  totalReviews: 25,
  mapsUrl: 'https://maps.app.goo.gl/rZCiUzF8EMck5Q4N6',
};

export const verifiedGoogleReviews: GoogleReview[] = [
  {
    initial: 'S',
    author: 'Suranga Suranga',
    meta: 'Verified Google Review · 6 photos',
    headline: 'Great quality & built to last.',
    quote: '“Highly recommended for automotive product. Bought products years ago, and it still works perfectly. Great quality.”',
    stars: 5,
  },
  {
    initial: 'T',
    author: 'Tharindu Bandara',
    meta: 'Verified Google Review',
    headline: 'Excellent service & fair price.',
    quote: '“Wrench and jack still in great condition after years. Excellent customer service and reasonable price.”',
    stars: 5,
  },
  {
    initial: 'P',
    author: 'Prasad Madusanka',
    meta: 'Verified Google Review · 6 photos',
    headline: 'Reliable after-sales support.',
    quote: '“After service eka hodai. Tire blaster ekai ballon jack ekai aragatta awuruddk witara wenawa driver.”',
    stars: 5,
  },
  {
    initial: 'L',
    author: 'Limasha Kavindi',
    meta: 'Verified Google Review',
    headline: 'Good products, fair pricing.',
    quote: '“The product is good and the price is reasonable.”',
    stars: 5,
  },
];

