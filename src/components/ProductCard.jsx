import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { useAddToCart } from '../hooks/useAddToCart';
import { Price, ProductImage, Rating, StockLabel } from './ui';

export default function ProductCard({ product }) {
  const { isWishlisted, toggleWishlist } = useStore();
  const addToCart = useAddToCart();
  const saved = isWishlisted(product.id);
  const soldOut = product.stock <= 0;

  return (
    <article className="card">
      <Link to={`/product/${product.id}`} className="card__media">
        <ProductImage product={product} />
        {product.badge && <span className="badge">{product.badge}</span>}
      </Link>
      <button
        type="button"
        className={`heart ${saved ? 'heart--on' : ''}`}
        onClick={() => toggleWishlist(product.id)}
        aria-pressed={saved}
        aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
      >
        {saved ? '♥' : '♡'}
      </button>
      <div className="card__body">
        <Link to={`/product/${product.id}`} className="card__title">
          {product.name}
        </Link>
        <Rating value={product.rating} reviews={product.reviews} />
        <Price price={product.price} compareAt={product.compareAt} />
        <StockLabel stock={product.stock} />
      </div>
      <button
        type="button"
        className="btn btn--primary btn--block"
        disabled={soldOut}
        onClick={() => addToCart(product)}
      >
        {soldOut ? 'Sold out' : 'Add to cart'}
      </button>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="card card--skeleton" aria-hidden="true">
      <div className="skeleton skeleton--media" />
      <div className="card__body">
        <div className="skeleton skeleton--line" />
        <div className="skeleton skeleton--line short" />
        <div className="skeleton skeleton--line shorter" />
      </div>
    </div>
  );
}
