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

// null → not clickable.
export function notificationHref(n: any): string | null {
  const data = notificationData(n);
  const bookingId = Number(data.booking_id) || 0;
  // Price revision push: data { booking_id, price_revision: true } (no type).
  if (bookingId && (data.price_revision === true || data.price_revision === 'true')) {
    return `/bookings/${bookingId}/price-revision`;
  }
  switch (data.type) {
    case 'customer_request':
      return '/requests';
    case 'visit_due_soon':
      return '/care-history';
    // dispatch_*, gardener_assigned, customer_no_show, visit_started,
    // visit_report, visit_follow_up … all point at the booking.
    default:
      if (bookingId) return `/bookings/${bookingId}`;
      break;
  }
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
