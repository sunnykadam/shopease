import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';

/** Adds to cart with stock checks and user feedback. */
export function useAddToCart() {
  const { addToCart, cartQty } = useStore();
  const toast = useToast();

  return (product, qty = 1) => {
    const inCart = cartQty(product.id);
    if (product.stock <= 0) {
      toast(`${product.name} is out of stock`, 'error');
      return false;
    }
    if (inCart + qty > product.stock) {
      toast(`Only ${product.stock} available. You already have ${inCart} in your cart.`, 'error');
      return false;
    }
    addToCart(product, qty);
    toast(`Added ${qty > 1 ? `${qty} × ` : ''}${product.name} to cart`);
    return true;
  };
}
