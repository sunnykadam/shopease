// Small presentational building blocks used across pages.
import { Link } from 'react-router-dom';
import { formatPrice } from '../utils/pricing';

export function ProductImage({ product, size = 'md' }) {
  return (
    <div
      className={`product-image product-image--${size}`}
      style={{ '--tint': product.color }}
      role="img"
      aria-label={product.name}
    >
      <span aria-hidden="true">{product.emoji}</span>
    </div>
  );
}

export function Rating({ value, reviews, compact = false }) {
  return (
    <span className="rating" title={`${value} out of 5`}>
      <span className="rating__stars" style={{ '--pct': `${(value / 5) * 100}%` }} aria-hidden="true">
        ★★★★★
      </span>
      <span className="rating__text">
        {value.toFixed(1)}
        {reviews != null && !compact && <span className="muted"> ({reviews.toLocaleString()})</span>}
      </span>
    </span>
  );
}

export function Price({ price, compareAt, large = false }) {
  return (
    <span className={`price ${large ? 'price--lg' : ''}`}>
      <span className="price__now">{formatPrice(price)}</span>
      {compareAt > price && (
        <>
          <s className="price__was">{formatPrice(compareAt)}</s>
          <span className="price__off">−{Math.round((1 - price / compareAt) * 100)}%</span>
        </>
      )}
    </span>
  );
}

export function StockLabel({ stock }) {
  if (stock <= 0) return <span className="stock stock--out">Out of stock</span>;
  if (stock <= 5) return <span className="stock stock--low">Only {stock} left</span>;
  return <span className="stock stock--in">In stock</span>;
}

export function QuantityControl({ value, max, onChange, size = 'md' }) {
  return (
    <div className={`qty qty--${size}`}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label="Decrease quantity">
        −
      </button>
      <span aria-live="polite">{value}</span>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="Increase quantity">
        +
      </button>
    </div>
  );
}

export function EmptyState({ emoji, title, children, action }) {
  return (
    <div className="empty">
      <div className="empty__emoji" aria-hidden="true">
        {emoji}
      </div>
      <h2>{title}</h2>
      {children && <p className="muted">{children}</p>}
      {action && (
        <Link className="btn btn--primary" to={action.to}>
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" aria-hidden="true" />
      <span className="muted">{label}</span>
    </div>
  );
}

export function SummaryRows({ totals }) {
  return (
    <dl className="summary-rows">
      <div>
        <dt>Subtotal ({totals.itemCount} {totals.itemCount === 1 ? 'item' : 'items'})</dt>
        <dd>{formatPrice(totals.subtotal)}</dd>
      </div>
      {totals.discount > 0 && (
        <div className="summary-rows__discount">
          <dt>Discount{totals.promo ? ` (${totals.promo.code})` : ''}</dt>
          <dd>−{formatPrice(totals.discount)}</dd>
        </div>
      )}
      <div>
        <dt>Shipping</dt>
        <dd>{totals.shipping === 0 ? 'Free' : formatPrice(totals.shipping)}</dd>
      </div>
      <div>
        <dt>Estimated tax</dt>
        <dd>{formatPrice(totals.tax)}</dd>
      </div>
      <div className="summary-rows__total">
        <dt>Total</dt>
        <dd>{formatPrice(totals.total)}</dd>
      </div>
    </dl>
  );
}

/** Shown when a page's data couldn't be loaded from the server. */
export function LoadError({ error }) {
  return (
    <div className="empty" role="alert">
      <div className="empty__emoji" aria-hidden="true">
        ⚠️
      </div>
      <h2>Couldn’t load this page</h2>
      <p className="muted">{error?.message ?? 'Something went wrong.'}</p>
      <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
        Try again
      </button>
    </div>
  );
}
