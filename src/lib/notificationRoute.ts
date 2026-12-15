// Where a notification should take the customer when tapped, from data.type
// (the same routing keys the mobile apps use). `data` is a JSON column and can
// arrive as a string depending on the DB driver, so parse defensively.

export function notificationData(n: any): Record<string, any> {
  const d = n?.data;
  if (!d) return {};
  if (typeof d === 'string') {
    try { const parsed = JSON.parse(d); return parsed && typeof parsed === 'object' ? parsed : {}; } catch { return {}; }
  }
  return typeof d === 'object' ? d : {};
}

export function notificationKind(n: any): string {
  return String(notificationData(n).type || '');
}

// null → not clickable (e.g. customer_request: the website has no requests page).
export function notificationHref(n: any): string | null {
  const data = notificationData(n);
  switch (data.type) {
    case 'wallet_recharge': {
      const amt = Math.ceil(Number(data.amount_needed) || 0);
      return amt > 0 ? `/wallet?amount=${amt}` : '/wallet';
    }
    case 'subscription_renewal':
    case 'subscription_expired':
      return '/subscriptions';
    case 'autopay':
      return '/autopay';
    default:
      return null;
  }
}
