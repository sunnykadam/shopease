import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import { EmptyState, LoadError } from '../components/ui';
import { fetchCategories, fetchProducts } from '../services/api';

const SORT_OPTIONS = [
  { value: 'featured', label: 'Featured' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Top rated' },
  { value: 'newest', label: 'Newest' },
];
const PRICE_OPTIONS = [0, 25, 50, 100, 250];
const RATING_OPTIONS = [0, 4, 4.5];

export default function Home() {
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Filters live in the URL so results are shareable and survive refresh.
  const filters = {
    q: params.get('q') ?? '',
    category: params.get('category') ?? '',
    sort: params.get('sort') ?? 'featured',
    maxPrice: Number(params.get('maxPrice')) || 0,
    minRating: Number(params.get('minRating')) || 0,
    inStock: params.get('inStock') === '1',
  };
  const query = params.toString();

  useEffect(() => {
    fetchCategories().then(setCategories, setError);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchProducts(filters).then(
      (result) => {
        if (!cancelled) {
          setProducts(result);
          setError(null);
          setLoading(false);
        }
      },
      (err) => {
        if (!cancelled) {
          setError(err);
          setLoading(false);
        }
      },
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const update = (key, value) => {
    const next = new URLSearchParams(params);
    if (value === '' || value === 0 || value === false || value == null) next.delete(key);
    else next.set(key, String(value));
    setParams(next, { replace: true });
  };

  const hasFilters = Boolean(
    filters.q || filters.category || filters.maxPrice || filters.minRating || filters.inStock,
  );
  const activeCategory = categories.find((c) => c.id === filters.category);
  const heading = filters.q
    ? `Results for “${filters.q}”`
    : activeCategory
      ? activeCategory.name
      : 'All products';

  return (
    <>
      {!hasFilters && (
        <section className="hero">
          <div>
            <p className="hero__eyebrow">Free shipping on orders over $50</p>
            <h1>Everything you need, delivered.</h1>
            <p className="hero__sub">
              Browse {categories.length || 'our'} categories of hand-picked products. Try code <b>SAVE10</b> for 10% off.
            </p>
          </div>
          <div className="hero__art" aria-hidden="true">
            🎧 🌿 👟 📚
          </div>
        </section>
      )}

      <div className="chips" role="tablist" aria-label="Categories">
        <button
          type="button"
          role="tab"
          aria-selected={!filters.category}
          className={`chip ${!filters.category ? 'chip--on' : ''}`}
          onClick={() => update('category', '')}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={filters.category === c.id}
            className={`chip ${filters.category === c.id ? 'chip--on' : ''}`}
            onClick={() => update('category', c.id)}
          >
            <span aria-hidden="true">{c.emoji}</span> {c.name}
          </button>
        ))}
      </div>

      <div className="catalog">
        <aside className={`filters ${filtersOpen ? 'filters--open' : ''}`} aria-label="Filters">
          <h2 className="filters__title">Filters</h2>

          <fieldset>
            <legend>Max price</legend>
            {PRICE_OPTIONS.map((p) => (
              <label key={p} className="radio">
                <input
                  type="radio"
                  name="maxPrice"
                  checked={filters.maxPrice === p}
                  onChange={() => update('maxPrice', p)}
                />
                {p ? `Under $${p}` : 'Any price'}
              </label>
            ))}
          </fieldset>

          <fieldset>
            <legend>Customer rating</legend>
            {RATING_OPTIONS.map((r) => (
              <label key={r} className="radio">
                <input
                  type="radio"
                  name="minRating"
                  checked={filters.minRating === r}
                  onChange={() => update('minRating', r)}
                />
                {r ? `${r}★ & up` : 'Any rating'}
              </label>
            ))}
          </fieldset>

          <fieldset>
            <legend>Availability</legend>
            <label className="radio">
              <input
                type="checkbox"
                checked={filters.inStock}
                onChange={(e) => update('inStock', e.target.checked ? '1' : '')}
              />
              In stock only
            </label>
          </fieldset>

          {hasFilters && (
            <button type="button" className="btn btn--ghost btn--block" onClick={() => setParams({}, { replace: true })}>
              Clear all filters
            </button>
          )}
        </aside>

        <section className="results">
          <div className="results__bar">
            <div>
              <h2 className="results__title">{heading}</h2>
              <span className="muted">{loading ? 'Loading…' : `${products.length} products`}</span>
            </div>
            <div className="results__controls">
              <button
                type="button"
                className="btn btn--ghost filters-toggle"
                onClick={() => setFiltersOpen((o) => !o)}
                aria-expanded={filtersOpen}
              >
                ⚙ Filters
              </button>
              <label className="sort">
                <span className="muted">Sort</span>
                <select value={filters.sort} onChange={(e) => update('sort', e.target.value === 'featured' ? '' : e.target.value)}>
                  {SORT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {loading ? (
            <div className="grid">
              {Array.from({ length: 8 }, (_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          ) : error ? (
            <LoadError error={error} />
          ) : products.length === 0 ? (
            <EmptyState emoji="🔎" title="No products match">
              Try a different search term or clear some filters.
            </EmptyState>
          ) : (
            <div className="grid">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
