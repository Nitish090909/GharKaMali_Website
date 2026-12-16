import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'My Requests — GharKaMali',
  description: 'Track the plants, pots, repotting and other requests you have raised with GharKaMali.',
  robots: { index: false, follow: false },
  alternates: { canonical: 'https://gharkamali.com/requests' },
};

export default function RequestsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
