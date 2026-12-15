import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Monthly Plant Care Plans — GharKaMali | From ₹1,199/month',
  description: 'Build your own monthly plant-care plan: choose your plants, visits per month and preferred visit day. Gardener availability is checked before you pay. From ₹1,199/month in Noida & Greater Noida.',
  keywords: [
    'monthly gardening plan', 'plant care subscription', 'mali subscription noida',
    'gardening package india', 'custom gardening plan', 'cheap gardening plan noida',
    'plant care package', 'weekly mali visit plan', 'bi-weekly garden visit',
    'home garden subscription', 'best plant care plan', 'affordable mali plan noida',
  ],
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-snippet': -1, 'max-image-preview': 'large' } },
  alternates: { canonical: 'https://gharkamali.com/plans' },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    siteName: 'GharKaMali',
    title: 'Monthly Plant Care Plans — GharKaMali | From ₹1,199/month',
    description: 'Build-your-own monthly plant care: your plants, your visits, your days. From ₹1,199/month.',
    url: 'https://gharkamali.com/plans',
    images: [{ url: 'https://gharkamali.com/logo.png', width: 1200, height: 630, alt: 'GharKaMali Plant Care Plans' }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@gharkamali',
    creator: '@gharkamali',
    title: 'Monthly Plant Care Plans — GharKaMali | From ₹1,199/month',
    description: 'Build-your-own monthly plant care from ₹1,199/month, or book a one-time visit today.',
    images: [{ url: 'https://gharkamali.com/logo.png', alt: 'GharKaMali Plant Care Plans' }],
  },
};

export default function PlansLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
