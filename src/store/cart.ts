'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import toast from 'react-hot-toast';

export interface CartItem {
  id: number;
  name: string;
  price: number;
  mrp: number;
  qty: number;
  gst_rate?: number; // products: GST % added on top of price at checkout
  category: string;
  icon: string; // SVG path data or identifier
  type?: 'product' | 'service';
  bookingDetails?: {
    plan_id?: number;
    plan_type?: string;
    zone_id?: number;
    geofence_id?: number;
    scheduled_date?: string;
    scheduled_time?: string;
    service_address?: string;
    service_latitude?: number;
    service_longitude?: number;
    plant_count?: number;
    vermicompost_kg?: number | null;
    addons?: { addon_id: number; quantity: number }[];
    // One-time visits: store items, catalogue service and the address parts
    // the server uses for pincode → zone resolution.
    products?: { product_id: number; quantity: number }[];
    service_type?: string;
    flat_no?: string;
    building?: string;
    area?: string;
    city?: string;
    state?: string;
    pincode?: string;
    locality?: string;
    customer_notes?: string;
    notes?: string;
    // Server quote total at the time it was added; sent back as expected_total.
    price?: number;
    auto_renew?: boolean;
    preferred_gardener_id?: number;
    coupon_code?: string;
  };
}

interface CartStore {
  items: CartItem[];
  isOpen: boolean;
  wantsMali: boolean;
  addItem: (item: Omit<CartItem, 'qty'>) => void;
  addService: (service: Omit<CartItem, 'qty' | 'type'> & { bookingDetails: CartItem['bookingDetails'] }) => void;
  removeItem: (id: number) => void;
  updateQty: (id: number, qty: number) => void;
  clearCart: () => void;
  pruneExpiredServices: () => number;
  openCart: () => void;
  closeCart: () => void;
  setWantsMali: (v: boolean) => void;
  totalItems: () => number;
  totalPrice: () => number;
}

export const useCart = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      wantsMali: false,

      addItem: (item) => {
        set(state => {
          const existing = state.items.find(i => i.id === item.id && (!i.type || i.type === 'product'));
          if (existing) {
            return { items: state.items.map(i => (i.id === item.id && (!i.type || i.type === 'product')) ? { ...i, qty: i.qty + 1 } : i) };
          }
          return { items: [...state.items, { ...item, type: 'product', qty: 1 } as CartItem] };
        });
      },

      addService: (service) => {
        set(state => {
          // Check if same service (plan_id + date + time) already exists
          const existing = state.items.find(i => 
            i.type === 'service' && 
            i.bookingDetails?.plan_id === service.bookingDetails?.plan_id &&
            i.bookingDetails?.scheduled_date === service.bookingDetails?.scheduled_date &&
            i.bookingDetails?.scheduled_time === service.bookingDetails?.scheduled_time
          );
          if (existing) {
            // Still open the drawer — a silent no-op leaves the user stuck
            // clicking "Add to Cart" with nothing visibly happening.
            toast('This visit is already in your cart', { icon: '🧑‍🌾' });
            return { ...state, isOpen: true };
          }
          toast.success('Gardener visit added to cart!');
          return { 
            items: [...state.items, { ...service, type: 'service', qty: 1 } as CartItem],
            isOpen: true 
          };
        });
      },

      removeItem: (id) => set(state => ({ items: state.items.filter((i, idx) => {
        // If it's a product, filter by ID. If it's a service, we might need more specific filtering, 
        // but for now let's assume one service of a type at a time or use a unique key.
        // Actually, let's just use the index or a unique ID for services in the future.
        // For simplicity now, we filter by the object reference or ID.
        return i.id !== id;
      }) })),

      updateQty: (id, qty) => {
        if (qty <= 0) {
          get().removeItem(id);
          return;
        }
        // Scope to products: the quantity stepper only exists for products, and a
        // product can share a numeric id with a service (different tables).
        set(state => ({ items: state.items.map(i => (i.id === id && (!i.type || i.type === 'product')) ? { ...i, qty } : i) }));
      },

      clearCart: () => set({ items: [], wantsMali: false }),

      // Persisted carts can carry service visits whose date has already passed —
      // those can never check out (the server rejects past dates), which used to
      // wedge the whole cart. Drop them and tell the caller how many went.
      pruneExpiredServices: () => {
        const today = new Date();
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        const stale = get().items.filter(i =>
          i.type === 'service' && i.bookingDetails?.scheduled_date && i.bookingDetails.scheduled_date < todayStr);
        if (stale.length) {
          set(state => ({ items: state.items.filter(i => !stale.includes(i)) }));
        }
        return stale.length;
      },

      openCart: () => set({ isOpen: true }),
      closeCart: () => set({ isOpen: false }),
      setWantsMali: (v) => set({ wantsMali: v }),

      totalItems: () => get().items.reduce((s, i) => s + i.qty, 0),
      totalPrice: () => get().items.reduce((s, i) => s + i.price * i.qty, 0),
    }),
    { name: 'gkm-cart', skipHydration: true }
  )
);
