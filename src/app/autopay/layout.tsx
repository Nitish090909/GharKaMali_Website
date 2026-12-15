import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Autopay — GharKaMali',
  description: 'Set up UPI or card autopay as a backup for your GharKaMali monthly plan renewals.',
  robots: { index: false, follow: false },
  alternates: { canonical: 'https://gharkamali.com/autopay' },
};

export default function AutopayLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
