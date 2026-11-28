import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { EmptyState, LoadError, ProductImage, Spinner, SummaryRows } from '../components/ui';
import { fetchOrder, fetchOrders } from '../services/api';
import { formatPrice } from '../utils/pricing';

const formatDate = (iso) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const STEPS = ['Processing', 'Shipped', 'Delivered'];

function StatusBadge({ status }) {
  return <span className={`status status--${status.toLowerCase()}`}>{status}</span>;
}

export function OrdersList() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchOrders().then(setOrders, setError);
  }, []);

  if (error) return <LoadError error={error} />;
  if (!orders) return <Spinner label="Loading orders…" />;
  if (orders.length === 0) {
    return (
      <EmptyState emoji="📦" title="No orders yet" action={{ to: '/', label: 'Start shopping' }}>
        When you place an order it’ll show up here.
      </EmptyState>
    );
  }

  return (
    <>
      <h1 className="page-title">Your orders</h1>
      <ul className="orders">
        {orders.map((o) => (
          <li key={o.id}>
            <Link to={`/orders/${o.id}`} className="panel order-row">
              <div className="order-row__thumbs">
                {o.items.slice(0, 3).map((i) => (
                  <ProductImage key={i.id} product={i} size="xs" />
                ))}
                {o.items.length > 3 && <span className="muted small">+{o.items.length - 3}</span>}
              </div>
              <div className="order-row__info">
                <b>{o.id}</b>
                <span className="muted small">
                  {formatDate(o.createdAt)} · {o.items.reduce((n, i) => n + i.qty, 0)} items
                </span>
              </div>
              <StatusBadge status={o.status} />
              <strong>{formatPrice(o.totals.total)}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const { state } = useLocation();
  const [order, setOrder] = useState(undefined);
  const [error, setError] = useState(null);

  useEffect(() => {
    setError(null);
    fetchOrder(id).then(setOrder, setError);
  }, [id]);

  if (error) return <LoadError error={error} />;
  if (order === undefined) return <Spinner label="Loading order…" />;
  if (order === null) {
    return <EmptyState emoji="🤷" title="Order not found" action={{ to: '/orders', label: 'View all orders' }} />;
  }

  const step = STEPS.indexOf(order.status);
  const itemCount = order.items.reduce((n, i) => n + i.qty, 0);

  return (
    <>
      {state?.justPlaced && (
        <div className="success-banner">
          <span className="success-banner__icon" aria-hidden="true">
            🎉
          </span>
          <div>
            <h1>Thank you, {order.customer.fullName.split(' ')[0]}!</h1>
            <p>
              Your order is confirmed. A (pretend) confirmation email is on its way to <b>{order.customer.email}</b>.
            </p>
          </div>
        </div>
      )}

      <div className="order-head">
        <div>
          <h2>Order {order.id}</h2>
          <span className="muted">Placed {formatDate(order.createdAt)}</span>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <ol className="tracker" aria-label="Order progress">
        {STEPS.map((s, i) => (
          <li key={s} className={i <= step ? 'tracker__step--done' : ''}>
            <span className="tracker__dot" aria-hidden="true">
              {i <= step ? '✓' : i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>

      <div className="two-col">
        <section className="panel">
          <h3>Items</h3>
          <ul className="mini-lines">
            {order.items.map((i) => (
              <li key={i.id}>
                <ProductImage product={i} size="xs" />
                <Link to={`/product/${i.id}`} className="mini-lines__name">
                  {i.name} <span className="muted">× {i.qty}</span>
                </Link>
                <span>{formatPrice(i.price * i.qty)}</span>
              </li>
            ))}
          </ul>
        </section>

        <aside className="stack">
          <section className="panel">
            <h3>Summary</h3>
            <SummaryRows totals={{ ...order.totals, itemCount, promo: order.promoCode ? { code: order.promoCode } : null }} />
          </section>
          <section className="panel small">
            <h3>Delivery</h3>
            <p>
              {order.customer.fullName}
              <br />
              {order.customer.address}
              <br />
              {order.customer.city} {order.customer.zip}
              <br />
              {order.customer.country}
            </p>
            <p className="muted">
              {order.shippingMethod.label} · {order.shippingMethod.eta}
            </p>
            <h3>Payment</h3>
            <p>
              {order.payment.brand} ending in {order.payment.last4}
            </p>
          </section>
        </aside>
      </div>

      <div className="actions">
        <Link to="/" className="btn btn--primary">
          Continue shopping
        </Link>
        <Link to="/orders" className="btn btn--ghost">
          All orders
        </Link>
      </div>
    </>
  );
}
