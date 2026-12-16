import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Plant Care History — GharKaMali',
  description: 'Your past garden visits, plant health, treatments and what is due next.',
  robots: { index: false, follow: false },
  alternates: { canonical: 'https://gharkamali.com/care-history' },
};

export default function CareHistoryLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
