import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { EmptyState, LoadError, Price, ProductImage, QuantityControl, Rating, Spinner, StockLabel } from '../components/ui';
import { useStore } from '../context/StoreContext';
import { useAddToCart } from '../hooks/useAddToCart';
import { fetchCategories, fetchProduct, fetchRelated } from '../services/api';

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isWishlisted, toggleWishlist, cartQty } = useStore();
  const addToCart = useAddToCart();
  const [product, setProduct] = useState(undefined); // undefined = loading, null = not found
  const [related, setRelated] = useState([]);
  const [category, setCategory] = useState(null);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setProduct(undefined);
    setQty(1);
    setError(null);
    (async () => {
      const p = await fetchProduct(id);
      if (cancelled) return;
      setProduct(p);
      if (!p) return;
      const [rel, cats] = await Promise.all([fetchRelated(p), fetchCategories()]);
      if (cancelled) return;
      setRelated(rel);
      setCategory(cats.find((c) => c.id === p.category) ?? null);
    })().catch((err) => {
      if (!cancelled) setError(err);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) return <LoadError error={error} />;
  if (product === undefined) return <Spinner label="Loading product…" />;
  if (product === null) {
    return (
      <EmptyState emoji="🤷" title="Product not found" action={{ to: '/', label: 'Back to shop' }}>
        It may have been removed, or the link is wrong.
      </EmptyState>
    );
  }

  const inCart = cartQty(product.id);
  const available = Math.max(0, product.stock - inCart);
  const saved = isWishlisted(product.id);
  const chosen = Math.min(qty, available);

  const onAdd = () => {
    if (addToCart(product, chosen)) setQty(1);
  };
  const onBuyNow = () => {
    if (addToCart(product, chosen)) navigate('/cart');
  };

  return (
    <>
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Shop</Link>
        <span aria-hidden="true">›</span>
        {category ? <Link to={`/?category=${category.id}`}>{category.name}</Link> : <span>…</span>}
        <span aria-hidden="true">›</span>
        <span className="muted">{product.name}</span>
      </nav>

      <div className="detail">
        <div className="detail__media">
          <ProductImage product={product} size="lg" />
          {product.badge && <span className="badge">{product.badge}</span>}
        </div>

        <div className="detail__info">
          <h1>{product.name}</h1>
          <Rating value={product.rating} reviews={product.reviews} />
          <Price price={product.price} compareAt={product.compareAt} large />
          <p className="detail__desc">{product.description}</p>

          <ul className="features">
            {product.features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>

          <div className="buy-box">
            <StockLabel stock={product.stock} />
            {inCart > 0 && (
              <p className="muted small">
                {inCart} already in your <Link to="/cart">cart</Link>.
              </p>
            )}
            {available > 0 ? (
              <>
                <div className="buy-box__row">
                  <QuantityControl value={chosen} max={available} onChange={setQty} />
                  <button type="button" className="btn btn--primary btn--grow" onClick={onAdd}>
                    Add to cart
                  </button>
                </div>
                <button type="button" className="btn btn--dark btn--block" onClick={onBuyNow}>
                  Buy now
                </button>
              </>
            ) : (
              product.stock > 0 && <p className="muted small">You have all available stock in your cart.</p>
            )}
            <button type="button" className="btn btn--ghost btn--block" onClick={() => toggleWishlist(product.id)}>
              {saved ? '♥ Saved to wishlist' : '♡ Save to wishlist'}
            </button>
          </div>

          <ul className="perks muted small">
            <li>🚚 Free standard shipping over $50</li>
            <li>↩️ 30-day free returns</li>
            <li>🔒 Secure checkout</li>
          </ul>
        </div>
      </div>

      {related.length > 0 && (
        <section className="related">
          <h2>You might also like</h2>
          <div className="grid">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
