import type { Metadata } from 'next';
import './globals.css';
import './fx.css';
import Providers from '@/components/Providers';
import { Toaster } from 'react-hot-toast';
import WhatsAppFloat from '@/components/WhatsAppFloat';
import SocialProofToast from '@/components/SocialProofToast';
import NotificationListener from '@/components/NotificationListener';
import OperationsBanner from '@/components/OperationsBanner';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://gharkamali.com';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'GharKaMali — Expert Plant Care at Home | Starting ₹349', template: '%s | GharKaMali' },
  description: 'Expert plant care at your home starting just ₹349. Professional gardeners in Noida & Greater Noida. Book your garden visit today!',
  keywords: ['gardening', 'garden care', 'plants', 'gardener', 'home garden', 'plant care', 'Noida gardener', 'plant service', 'GharKaMali'],
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    siteName: 'GharKaMali',
    url: SITE_URL,
    title: 'GharKaMali — Expert Plant Care at Home | Starting ₹349',
    description: 'Expert plant care at your home starting just ₹349. Professional gardeners in Noida & Greater Noida. Book your garden visit today!',
    images: [
      {
        url: `${SITE_URL}/logo.png`,
        width: 1200,
        height: 630,
        alt: 'GharKaMali — Professional Plant Care',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'GharKaMali — Expert Plant Care at Home | Starting ₹349',
    description: 'Expert plant care at your home starting just ₹349. Professional gardeners in Noida & Greater Noida.',
    images: [`${SITE_URL}/logo.png`],
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48', type: 'image/x-icon' },
      { url: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/favicon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: '/favicon-32.png',
  },
};

// Smooth scroll and page transition removed for now

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="facebook-domain-verification" content="hgaby49xlwkoefj0q4c8pjp8hfdr4q" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Poppins:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400&display=swap"
          rel="stylesheet"
        />
        {/* Google Analytics */}
        <script async src="https://www.googletagmanager.com/gtag/js?id=GA_MEASUREMENT_ID"></script>
        <script dangerouslySetInnerHTML={{
          __html: `
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'GA_MEASUREMENT_ID');
          `
        }} />
        {/* ── Schema Markup — LocalBusiness + Service ─────────────────── */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'LocalBusiness',
              name: 'GharKaMali',
              description: 'Expert plant care at your home. One-time gardener visits from ₹349 and build-your-own monthly plant-care plans from ₹1,199/month.',
              url: 'https://gharkamali.com',
              telephone: '+91-9999999999',
              address: {
                '@type': 'PostalAddress',
                addressLocality: 'Noida',
                addressRegion: 'Uttar Pradesh',
                addressCountry: 'IN',
              },
              areaServed: ['Noida', 'Greater Noida', 'Delhi NCR'],
              priceRange: '₹349 - ₹14999',
              image: 'https://gharkamali.com/logo.png',
              sameAs: [
                'https://www.instagram.com/gharkamali',
                'https://www.facebook.com/gharkamali',
              ],
              hasOfferCatalog: {
                '@type': 'OfferCatalog',
                name: 'Gardening Services',
                itemListElement: [
                  {
                    '@type': 'Offer',
                    itemOffered: {
                      '@type': 'Service',
                      name: 'Regular Garden Maintenance',
                      description: 'Professional gardener visits for regular plant care and garden maintenance',
                    },
                  },
                  {
                    '@type': 'Offer',
                    itemOffered: {
                      '@type': 'Service',
                      name: 'Plant Expert Consultation',
                      description: 'Expert botanical consultation for plant health, landscaping, and garden design',
                    },
                  },
                ],
              },
            }),
          }}
        />
        {/* ── Meta Pixel ─────────────────────────────────────────────────── */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function()
              {n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};
              if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
              n.queue=[];t=b.createElement(e);t.async=!0;
              t.src=v;s=b.getElementsByTagName(e)[0];
              s.parentNode.insertBefore(t,s)}(window,document,'script',
              'https://connect.facebook.net/en_US/fbevents.js');
              fbq('init','1684127352784578');
              fbq('track','PageView');
            `,
          }}
        />
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img height="1" width="1" style={{ display: 'none' }} src="https://www.facebook.com/tr?id=1684127352784578&ev=PageView&noscript=1" alt="" />
        </noscript>
      </head>
      <body>
        <OperationsBanner />
        <Providers>{children}</Providers>
        <WhatsAppFloat />
        <SocialProofToast />
        <NotificationListener />
        <Toaster
          position="top-center"
          toastOptions={{
            duration: 3500,
            style: {
              fontFamily: "'Poppins', sans-serif",
              fontSize: '0.88rem',
              fontWeight: 500,
              borderRadius: '16px',
              padding: '14px 20px',
              maxWidth: '400px',
              boxShadow: '0 12px 40px rgba(0,0,0,0.4)',
              background: '#0A1A13',
              color: '#E8F0EC',
              border: '1px solid rgba(201,168,76,0.15)',
            },
            success: {
              iconTheme: { primary: '#1E7A58', secondary: '#fff' },
              style: { background: '#0A1A13', color: '#4ADE80', border: '1px solid rgba(30,122,88,0.25)' },
            },
            error: {
              style: { background: '#0A1A13', color: '#FCA5A5', border: '1px solid rgba(220,38,38,0.25)' },
            },
          }}
        />
      </body>
    </html>
  );
}
