// Where a homepage hero banner's button leads, and what it says. link_type + link_value are set in the admin
// panel; the backend's banner.controller.js lists every page key and service.

export interface Banner {
  id: number; title?: string | null; image_url: string;
  web_image_url?: string | null; mobile_image_url?: string | null; cta_text?: string | null;
  link_type?: string; link_value?: string | null; link_name?: string | null; link_slug?: string | null;
}

const PAGES: Record<string, string> = {
  book: '/book',
  'monthly-care': '/book/monthly',
  plans: '/plans',
  services: '/services',
  shop: '/shop',
  'green-makeover': '/green-makeover',
  prive: '/prive',
  plantopedia: '/plantopedia',
  wallet: '/wallet',
  subscriptions: '/subscriptions',
  bookings: '/bookings',
};

// null → not clickable.
export function bannerHref(b: Banner): string | null {
  const value = b.link_value || '';
  switch (b.link_type) {
    case 'page': return PAGES[value] ?? '/book';
    case 'service':
      if (value === 'one-time-plant-care') return '/book';
      if (value === 'monthly-plant-care') return '/book/monthly';
      // The only service the booking page can preselect; the rest have a detail
      // page with a Book button.
      if (value === 'plant-pest-control') return `/book?service=${value}`;
      return `/services/${encodeURIComponent(value)}`;
    case 'product': return `/shop/${encodeURIComponent(value)}`;
    case 'category': return b.link_slug ? `/shop/c/${encodeURIComponent(b.link_slug)}` : '/shop';
    case 'url': return value.startsWith('https://') ? value : null;
    default: return null;
  }
}

const PAGE_CTAS: Record<string, string> = {
  'monthly-care': 'Plan Monthly Care',
  plans: 'View Plans',
  services: 'See All Services',
  shop: 'Shop Plants',
  'green-makeover': 'Explore Green Makeover',
  prive: 'Explore Privé',
  plantopedia: 'Open Plantopedia',
  wallet: 'Open Wallet',
  subscriptions: 'My Subscriptions',
  bookings: 'My Bookings',
};

// null → keep the normal booking button (also for picture-only banners).
export function bannerCta(b: Banner | undefined, bookLabel: string): { href: string; label: string } | null {
  const href = b && bannerHref(b);
  if (!b || !href) return null;
  const auto = () => {
    if (href === '/book') return bookLabel;
    if (b.link_type === 'page') return PAGE_CTAS[b.link_value || ''] ?? bookLabel;
    if (b.link_type === 'service') return `Book ${b.link_name || 'Service'}`;
    if (href.startsWith('https://wa.me/')) return 'Chat on WhatsApp';
    if (b.link_type === 'url') return 'Learn More';
    return `Shop ${b.link_name || 'Now'}`;
  };
  return { href, label: b.cta_text || auto() };
}
