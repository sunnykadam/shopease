import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ProductImage, SummaryRows } from '../components/ui';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { useSession } from '../lib/authClient';
import { placeOrder } from '../services/api';
import { load, save } from '../services/storage';
import { SHIPPING_METHODS, computeTotals, formatPrice } from '../utils/pricing';

const EMPTY_FORM = {
  fullName: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  zip: '',
  country: 'United States',
  cardName: '',
  cardNumber: '',
  expiry: '',
  cvc: '',
};

const digits = (s) => s.replace(/\D/g, '');

function luhn(num) {
  let sum = 0;
  for (let i = 0; i < num.length; i++) {
    let d = Number(num[num.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

function cardBrand(num) {
  if (/^4/.test(num)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(num)) return 'Mastercard';
  if (/^3[47]/.test(num)) return 'Amex';
  return 'Card';
}

function validate(f) {
  const e = {};
  if (!f.fullName.trim()) e.fullName = 'Enter your full name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = 'Enter a valid email address.';
  if (!f.address.trim()) e.address = 'Enter a street address.';
  if (!f.city.trim()) e.city = 'Enter a city.';
  if (!/^[A-Za-z0-9 -]{3,10}$/.test(f.zip.trim())) e.zip = 'Enter a valid postal code.';

  const num = digits(f.cardNumber);
  if (!f.cardName.trim()) e.cardName = 'Enter the name on the card.';
  if (num.length < 13 || num.length > 19 || !luhn(num)) e.cardNumber = 'Enter a valid card number.';

  const m = f.expiry.match(/^(\d{2})\s*\/\s*(\d{2})$/);
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) {
    e.expiry = 'Use MM/YY.';
  } else {
    const expires = new Date(2000 + Number(m[2]), Number(m[1])); // first day of the following month
    if (expires <= new Date()) e.expiry = 'This card has expired.';
  }
  if (!/^\d{3,4}$/.test(f.cvc)) e.cvc = '3 or 4 digits.';
  return e;
}

// Light input masking for card fields.
const formatters = {
  cardNumber: (v) => digits(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 '),
  expiry: (v) => {
    const d = digits(v).slice(0, 4);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  },
  cvc: (v) => digits(v).slice(0, 4),
};

function Field({ label, name, form, errors, onChange, className = '', ...props }) {
  return (
    <label className={`field ${className}`}>
      <span>{label}</span>
      <input
        name={name}
        value={form[name]}
        onChange={onChange}
        aria-invalid={Boolean(errors[name])}
        {...props}
      />
      {errors[name] && <span className="field-error">{errors[name]}</span>}
    </label>
  );
}

export default function Checkout() {
  const { cart, totals, promoCode, shippingMethod, setShippingMethod, clearCart } = useStore();
  const toast = useToast();
  const navigate = useNavigate();
  const { data: session } = useSession();
  // Pre-fill contact & address from the last order (card details are never saved),
  // falling back to the account's name and email.
  const [form, setForm] = useState(() => {
    const saved = { ...EMPTY_FORM, ...load('customer', {}) };
    return {
      ...saved,
      fullName: saved.fullName || session?.user.name || '',
      email: saved.email || session?.user.email || '',
    };
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const placed = useRef(false);

  if (cart.length === 0 && !placed.current) return <Navigate to="/cart" replace />;

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: formatters[name] ? formatters[name](value) : value }));
    if (errors[name]) setErrors((er) => ({ ...er, [name]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) {
      document.querySelector(`[name="${Object.keys(found)[0]}"]`)?.focus();
      return;
    }

    setSubmitting(true);
    setServerError('');
    const { fullName, email, phone, address, city, zip, country } = form;
    const customer = { fullName, email, phone, address, city, zip, country };
    const num = digits(form.cardNumber);
    try {
      const order = await placeOrder({
        items: cart,
        customer,
        shippingMethod,
        promoCode,
        payment: { brand: cardBrand(num), last4: num.slice(-4) },
      });
      save('customer', customer);
      placed.current = true;
      clearCart();
      toast('Order placed!');
      navigate(`/orders/${order.id}`, { replace: true, state: { justPlaced: true } });
    } catch (err) {
      setServerError(err.message);
      setSubmitting(false);
    }
  };

  const fieldProps = { form, errors, onChange };

  return (
    <>
      <h1 className="page-title">Checkout</h1>
      <form className="two-col" onSubmit={onSubmit} noValidate>
        <div className="stack">
          <section className="panel">
            <h2>Contact</h2>
            <div className="form-grid">
              <Field label="Full name" name="fullName" autoComplete="name" className="span-2" {...fieldProps} />
              <Field label="Email" name="email" type="email" autoComplete="email" {...fieldProps} />
              <Field label="Phone (optional)" name="phone" type="tel" autoComplete="tel" {...fieldProps} />
            </div>
          </section>

          <section className="panel">
            <h2>Shipping address</h2>
            <div className="form-grid">
              <Field label="Street address" name="address" autoComplete="street-address" className="span-2" {...fieldProps} />
              <Field label="City" name="city" autoComplete="address-level2" {...fieldProps} />
              <Field label="Postal code" name="zip" autoComplete="postal-code" {...fieldProps} />
              <label className="field span-2">
                <span>Country</span>
                <select name="country" value={form.country} onChange={onChange}>
                  {['United States', 'Canada', 'United Kingdom', 'Australia', 'Germany', 'Other'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className="panel">
            <h2>Delivery</h2>
            <div className="options">
              {SHIPPING_METHODS.map((m) => {
                const cost = computeTotals(cart, m.id, promoCode).shipping;
                return (
                  <label key={m.id} className={`option ${shippingMethod === m.id ? 'option--on' : ''}`}>
                    <input
                      type="radio"
                      name="shipping"
                      checked={shippingMethod === m.id}
                      onChange={() => setShippingMethod(m.id)}
                    />
                    <span className="option__main">
                      <b>{m.label}</b>
                      <span className="muted small">
                        {m.eta}
                        {m.freeOver ? ` · free over ${formatPrice(m.freeOver)}` : ''}
                      </span>
                    </span>
                    <span>{cost === 0 ? 'Free' : formatPrice(cost)}</span>
                  </label>
                );
              })}
            </div>
          </section>

          <section className="panel">
            <h2>Payment</h2>
            <p className="notice">
              🧪 Demo mode: no money is charged. Use test card <b>4242 4242 4242 4242</b>, any future date and any CVC.
            </p>
            <div className="form-grid">
              <Field label="Name on card" name="cardName" autoComplete="cc-name" className="span-2" {...fieldProps} />
              <Field
                label="Card number"
                name="cardNumber"
                inputMode="numeric"
                autoComplete="cc-number"
                placeholder="1234 5678 9012 3456"
                className="span-2"
                {...fieldProps}
              />
              <Field label="Expiry" name="expiry" inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" {...fieldProps} />
              <Field label="CVC" name="cvc" inputMode="numeric" autoComplete="cc-csc" placeholder="123" {...fieldProps} />
            </div>
          </section>
        </div>

        <aside className="panel summary">
          <h2>Your order</h2>
          <ul className="mini-lines">
            {cart.map((i) => (
              <li key={i.id}>
                <ProductImage product={i} size="xs" />
                <span className="mini-lines__name">
                  {i.name} <span className="muted">× {i.qty}</span>
                </span>
                <span>{formatPrice(i.price * i.qty)}</span>
              </li>
            ))}
          </ul>
          <SummaryRows totals={totals} />
          {serverError && <p className="alert">{serverError}</p>}
          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? 'Placing order…' : `Place order · ${formatPrice(totals.total)}`}
          </button>
          <Link to="/cart" className="link small">
            ← Back to cart
          </Link>
        </aside>
      </form>
    </>
  );
}
