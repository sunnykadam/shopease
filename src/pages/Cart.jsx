import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState, ProductImage, QuantityControl, SummaryRows } from '../components/ui';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { formatPrice, validatePromo } from '../utils/pricing';

export default function Cart() {
  const { cart, totals, setQty, removeFromCart, promoCode, setPromoCode } = useStore();
  const toast = useToast();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [promoError, setPromoError] = useState('');

  if (cart.length === 0) {
    return (
      <EmptyState emoji="🛒" title="Your cart is empty" action={{ to: '/', label: 'Start shopping' }}>
        Items you add will appear here and stay saved, even if you close the tab.
      </EmptyState>
    );
  }

  const applyPromo = (e) => {
    e.preventDefault();
    const error = validatePromo(code, totals.subtotal);
    setPromoError(error ?? '');
    if (!error) {
      setPromoCode(code.trim().toUpperCase());
      setCode('');
      toast('Promo code applied');
    }
  };

  // A saved code may stop qualifying when items are removed.
  const promoInactive = promoCode && !totals.promo;
  const freeShippingGap = 50 - (totals.subtotal - totals.discount);

  return (
    <>
      <h1 className="page-title">Shopping cart</h1>
      <div className="two-col">
        <section className="panel">
          <ul className="lines">
            {cart.map((item) => (
              <li key={item.id} className="line">
                <Link to={`/product/${item.id}`} className="line__media">
                  <ProductImage product={item} size="sm" />
                </Link>
                <div className="line__info">
                  <Link to={`/product/${item.id}`} className="line__name">
                    {item.name}
                  </Link>
                  <span className="muted small">{formatPrice(item.price)} each</span>
                  {item.qty >= item.stock && <span className="stock stock--low small">Max available</span>}
                </div>
                <QuantityControl
                  size="sm"
                  value={item.qty}
                  max={item.stock}
                  onChange={(q) => setQty(item.id, q)}
                />
                <strong className="line__total">{formatPrice(item.price * item.qty)}</strong>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => removeFromCart(item.id)}
                  aria-label={`Remove ${item.name}`}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <Link to="/" className="link">
            ← Continue shopping
          </Link>
        </section>

        <aside className="panel summary">
          <h2>Order summary</h2>
          {totals.shippingMethod.id === 'standard' && freeShippingGap > 0 && totals.shipping > 0 && (
            <p className="notice">
              Add <b>{formatPrice(freeShippingGap)}</b> more for free standard shipping.
            </p>
          )}
          <SummaryRows totals={totals} />

          {promoCode ? (
            <div className={`promo-applied ${promoInactive ? 'promo-applied--warn' : ''}`}>
              <span>
                🏷️ <b>{promoCode}</b>{' '}
                {promoInactive ? '— no longer qualifies' : `— ${totals.promo.label}`}
              </span>
              <button type="button" className="link-btn" onClick={() => setPromoCode(null)}>
                Remove
              </button>
            </div>
          ) : (
            <form className="promo" onSubmit={applyPromo}>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Promo code"
                aria-label="Promo code"
              />
              <button type="submit" className="btn btn--ghost" disabled={!code.trim()}>
                Apply
              </button>
            </form>
          )}
          {promoError && <p className="field-error">{promoError}</p>}
          <p className="muted small">Try SAVE10, WELCOME5 or FREESHIP.</p>

          <button type="button" className="btn btn--primary btn--block" onClick={() => navigate('/checkout')}>
            Proceed to checkout
          </button>
        </aside>
      </div>
    </>
  );
}
