import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { safeNext, signIn, signUp, useSession } from '../lib/authClient';

const MIN_PASSWORD = 8;

function validate(mode, f) {
  const e = {};
  if (mode === 'signup' && !f.name.trim()) e.name = 'Enter your name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = 'Enter a valid email address.';
  if (mode === 'signup' && f.password.length < MIN_PASSWORD) {
    e.password = `Use at least ${MIN_PASSWORD} characters.`;
  } else if (!f.password) {
    e.password = 'Enter your password.';
  }
  if (mode === 'signup' && f.confirm !== f.password) e.confirm = 'Passwords don’t match.';
  return e;
}

/** Sign-in and sign-up share one form; `mode` picks which. */
export default function AuthPage({ mode }) {
  const isSignup = mode === 'signup';
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const navigate = useNavigate();
  const toast = useToast();
  const { data: session, isPending } = useSession();

  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isPending) return <Spinner label="Checking your session…" />;
  // Already signed in (and not in the middle of submitting): go where they were headed.
  if (session && !submitting) return <Navigate to={next} replace />;

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (errors[name]) setErrors((er) => ({ ...er, [name]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validate(mode, form);
    setErrors(found);
    if (Object.keys(found).length) return;

    setSubmitting(true);
    setServerError('');
    const email = form.email.trim();
    const { error } = isSignup
      ? await signUp.email({ name: form.name.trim(), email, password: form.password })
      : await signIn.email({ email, password: form.password, rememberMe: true });

    if (error) {
      setServerError(
        error.status === 429
          ? 'Too many attempts. Please wait a minute and try again.'
          : (error.message ?? 'Something went wrong. Please try again.'),
      );
      setSubmitting(false);
      return;
    }
    toast(isSignup ? 'Welcome to ShopEase!' : 'Signed in');
    navigate(next, { replace: true });
  };

  const field = (label, name, props) => (
    <label className="field">
      <span>{label}</span>
      <input name={name} value={form[name]} onChange={onChange} aria-invalid={Boolean(errors[name])} {...props} />
      {errors[name] && <span className="field-error">{errors[name]}</span>}
    </label>
  );

  const otherLink = `${isSignup ? '/login' : '/signup'}${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`;

  return (
    <div className="auth">
      <form className="panel auth__card" onSubmit={onSubmit} noValidate>
        <h1>{isSignup ? 'Create your account' : 'Sign in'}</h1>
        <p className="muted">
          {isSignup ? 'Track orders and check out faster.' : 'Welcome back! Sign in to check out and see your orders.'}
        </p>

        {isSignup && field('Name', 'name', { autoComplete: 'name', autoFocus: true })}
        {field('Email', 'email', { type: 'email', autoComplete: 'email', autoFocus: !isSignup })}
        {field('Password', 'password', {
          type: 'password',
          autoComplete: isSignup ? 'new-password' : 'current-password',
          ...(isSignup && { 'aria-describedby': 'pw-hint' }),
        })}
        {isSignup && !errors.password && (
          <span id="pw-hint" className="muted small">
            At least {MIN_PASSWORD} characters.
          </span>
        )}
        {isSignup && field('Confirm password', 'confirm', { type: 'password', autoComplete: 'new-password' })}

        {serverError && (
          <p className="alert" role="alert">
            {serverError}
          </p>
        )}
        <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
          {submitting ? (isSignup ? 'Creating account…' : 'Signing in…') : isSignup ? 'Create account' : 'Sign in'}
        </button>
        <p className="small auth__switch">
          {isSignup ? 'Already have an account? ' : 'New to ShopEase? '}
          <Link to={otherLink} className="link-inline">
            {isSignup ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </form>
    </div>
  );
}
