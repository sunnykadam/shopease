import { useEffect, useState } from 'react';
import ProductCard from '../components/ProductCard';
import { EmptyState, LoadError, Spinner } from '../components/ui';
import { useStore } from '../context/StoreContext';
import { fetchProducts } from '../services/api';

export default function Wishlist() {
  const { wishlist } = useStore();
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchProducts().then(setProducts, setError);
  }, []);

  if (error) return <LoadError error={error} />;
  if (!products) return <Spinner label="Loading wishlist…" />;

  // Preserve the order items were saved in.
  const saved = wishlist.map((id) => products.find((p) => p.id === id)).filter(Boolean);

  if (saved.length === 0) {
    return (
      <EmptyState emoji="♡" title="Your wishlist is empty" action={{ to: '/', label: 'Discover products' }}>
        Tap the heart on any product to save it for later.
      </EmptyState>
    );
  }

  return (
    <>
      <h1 className="page-title">Wishlist</h1>
      <p className="muted">{saved.length} saved {saved.length === 1 ? 'item' : 'items'}</p>
      <div className="grid">
        {saved.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </>
  );
}
