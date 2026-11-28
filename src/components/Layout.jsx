import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { useSession } from '../lib/authClient';
import { resetDemoData } from '../services/api';
import { signOutHere } from '../services/session';

function AccountNav() {
  const { data: session, isPending } = useSession();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  if (isPending) return <span className="nav__link nav__link--placeholder" aria-hidden="true" />;

  if (!session) {
    // Come back to the current page after signing in (but not to the sign-in page itself).
    const here = ['/login', '/signup'].includes(pathname) ? '' : `?next=${encodeURIComponent(pathname + search)}`;
    return (
      <NavLink to={`/login${here}`} className="nav__link">
        <span aria-hidden="true">👤</span>
        <span className="nav__label">Sign in</span>
      </NavLink>
    );
  }

  const onSignOut = async () => {
    await signOutHere();
    toast('Signed out');
    navigate('/');
  };

  const firstName = session.user.name?.split(' ')[0] || 'Account';
  return (
    <>
      <NavLink to="/account" className="nav__link" title={session.user.email}>
        <span aria-hidden="true">👤</span>
        <span className="nav__label">{firstName}</span>
      </NavLink>
      <button type="button" className="nav__link nav__btn" onClick={onSignOut}>
        <span className="nav__label">Sign out</span>
        <span aria-hidden="true" className="nav__icon-only">⏻</span>
      </button>
    </>
  );
}

function Header() {
  const { totals, wishlist } = useStore();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [term, setTerm] = useState(params.get('q') ?? '');

  // Keep the box in sync when the URL changes (back button, clearing filters…).
  useEffect(() => {
    if (pathname === '/') setTerm(params.get('q') ?? '');
  }, [pathname, params]);

  const onSubmit = (e) => {
    e.preventDefault();
    const next = new URLSearchParams(pathname === '/' ? params : undefined);
    if (term.trim()) next.set('q', term.trim());
    else next.delete('q');
    navigate({ pathname: '/', search: next.toString() });
  };

  return (
    <header className="header">
      <div className="container header__inner">
        <Link to="/" className="logo">
          <span aria-hidden="true">🛍️</span> ShopEase
        </Link>
        <form className="search" role="search" onSubmit={onSubmit}>
          <input
            type="search"
            placeholder="Search products…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            aria-label="Search products"
          />
          <button type="submit" aria-label="Search">
            🔍
          </button>
        </form>
        <nav className="nav">
          <NavLink to="/wishlist" className="nav__link">
            <span aria-hidden="true">♡</span>
            <span className="nav__label">Wishlist</span>
            {wishlist.length > 0 && <span className="pill">{wishlist.length}</span>}
          </NavLink>
          <NavLink to="/orders" className="nav__link">
            <span aria-hidden="true">📦</span>
            <span className="nav__label">Orders</span>
          </NavLink>
          <NavLink to="/cart" className="nav__link nav__link--cart">
            <span aria-hidden="true">🛒</span>
            <span className="nav__label">Cart</span>
            {totals.itemCount > 0 && <span className="pill pill--accent">{totals.itemCount}</span>}
          </NavLink>
          <AccountNav />
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  const { reload } = useStore();
  const { data: session } = useSession();
  const toast = useToast();
  const navigate = useNavigate();

  const onReset = async () => {
    const what = session ? 'your cart, wishlist and orders' : 'your cart and wishlist';
    if (!window.confirm(`Clear ${what}?`)) return;
    try {
      await resetDemoData({ signedIn: Boolean(session) });
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    reload();
    toast('Demo data reset');
    navigate('/');
  };

  return (
    <footer className="footer">
      <div className="container footer__inner">
        <span className="muted">© {new Date().getFullYear()} ShopEase · Demo store, no real payments</span>
        <button type="button" className="link-btn" onClick={onReset}>
          Reset demo data
        </button>
      </div>
    </footer>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  // Braces matter: newer browsers return a Promise from scrollTo, and an
  // effect may only return a cleanup function.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="app">
      <Header />
      <main className="container main">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
