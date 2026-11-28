import { Navigate, useLocation } from 'react-router-dom';
import { useSession } from '../lib/authClient';
import { Spinner } from './ui';

/** Renders children for signed-in users; sends everyone else to sign in, then back here. */
export default function RequireAuth({ children }) {
  const { data: session, isPending } = useSession();
  const { pathname, search } = useLocation();

  if (isPending) return <Spinner label="Checking your session…" />;
  if (!session) {
    const next = encodeURIComponent(pathname + search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return children;
}
