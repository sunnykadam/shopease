import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import RequireAuth from './components/RequireAuth';
import { EmptyState } from './components/ui';
import Account from './pages/Account';
import AuthPage from './pages/Auth';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import Home from './pages/Home';
import { OrderDetail, OrdersList } from './pages/Orders';
import ProductDetail from './pages/ProductDetail';
import Wishlist from './pages/Wishlist';

// Browsing, cart and wishlist are open to everyone; checkout, orders and the
// account page need a signed-in user.
const signedIn = (page) => <RequireAuth>{page}</RequireAuth>;

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="product/:id" element={<ProductDetail />} />
        <Route path="cart" element={<Cart />} />
        <Route path="wishlist" element={<Wishlist />} />
        <Route path="login" element={<AuthPage mode="signin" />} />
        <Route path="signup" element={<AuthPage mode="signup" />} />
        <Route path="checkout" element={signedIn(<Checkout />)} />
        <Route path="orders" element={signedIn(<OrdersList />)} />
        <Route path="orders/:id" element={signedIn(<OrderDetail />)} />
        <Route path="account" element={signedIn(<Account />)} />
        <Route
          path="*"
          element={
            <EmptyState emoji="🧭" title="Page not found" action={{ to: '/', label: 'Go to the shop' }}>
              The page you’re looking for doesn’t exist.
            </EmptyState>
          }
        />
      </Route>
    </Routes>
  );
}
