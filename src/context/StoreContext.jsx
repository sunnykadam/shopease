import { createContext, useContext, useEffect, useMemo, useReducer } from 'react';
import { load, save, storageKey } from '../services/storage';
import { computeTotals } from '../utils/pricing';

const StoreContext = createContext(null);

const readPersisted = () => ({
  cart: load('cart', []),
  wishlist: load('wishlist', []),
  promoCode: load('promoCode', null),
  shippingMethod: load('shippingMethod', 'standard'),
});

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

function reducer(state, action) {
  switch (action.type) {
    case 'cart/add': {
      const { product, qty } = action;
      const existing = state.cart.find((i) => i.id === product.id);
      if (existing) {
        return {
          ...state,
          cart: state.cart.map((i) =>
            i.id === product.id
              ? { ...i, stock: product.stock, price: product.price, qty: clamp(i.qty + qty, 1, product.stock) }
              : i,
          ),
        };
      }
      const { id, name, price, emoji, color, stock } = product;
      return { ...state, cart: [...state.cart, { id, name, price, emoji, color, stock, qty: clamp(qty, 1, stock) }] };
    }
    case 'cart/setQty':
      return {
        ...state,
        cart: state.cart.map((i) => (i.id === action.id ? { ...i, qty: clamp(action.qty, 1, i.stock) } : i)),
      };
    case 'cart/remove':
      return { ...state, cart: state.cart.filter((i) => i.id !== action.id) };
    case 'cart/clear':
      return { ...state, cart: [], promoCode: null };
    case 'promo/set':
      return { ...state, promoCode: action.code };
    case 'shipping/set':
      return { ...state, shippingMethod: action.id };
    case 'wishlist/toggle':
      return {
        ...state,
        wishlist: state.wishlist.includes(action.id)
          ? state.wishlist.filter((id) => id !== action.id)
          : [...state.wishlist, action.id],
      };
    case 'hydrate':
      return readPersisted();
    default:
      return state;
  }
}

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, readPersisted);

  useEffect(() => {
    save('cart', state.cart);
  }, [state.cart]);
  useEffect(() => {
    save('wishlist', state.wishlist);
  }, [state.wishlist]);
  useEffect(() => {
    save('promoCode', state.promoCode);
  }, [state.promoCode]);
  useEffect(() => {
    save('shippingMethod', state.shippingMethod);
  }, [state.shippingMethod]);

  // Keep multiple open tabs in sync.
  useEffect(() => {
    const keys = ['cart', 'wishlist', 'promoCode', 'shippingMethod'].map(storageKey);
    const onStorage = (e) => {
      if (e.key === null || keys.includes(e.key)) dispatch({ type: 'hydrate' });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const value = useMemo(() => {
    const totals = computeTotals(state.cart, state.shippingMethod, state.promoCode);
    return {
      ...state,
      totals,
      cartQty: (id) => state.cart.find((i) => i.id === id)?.qty ?? 0,
      isWishlisted: (id) => state.wishlist.includes(id),
      addToCart: (product, qty = 1) => dispatch({ type: 'cart/add', product, qty }),
      setQty: (id, qty) => dispatch({ type: 'cart/setQty', id, qty }),
      removeFromCart: (id) => dispatch({ type: 'cart/remove', id }),
      clearCart: () => dispatch({ type: 'cart/clear' }),
      setPromoCode: (code) => dispatch({ type: 'promo/set', code }),
      setShippingMethod: (id) => dispatch({ type: 'shipping/set', id }),
      toggleWishlist: (id) => dispatch({ type: 'wishlist/toggle', id }),
      reload: () => dispatch({ type: 'hydrate' }),
    };
  }, [state]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>');
  return ctx;
}
