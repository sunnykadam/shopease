import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { authClient, useSession } from '../lib/authClient';
import { signOutEverywhere } from '../services/session';

const dateTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

/** "Chrome on Windows" from a user-agent string. Good enough to recognise your own devices. */
function describeDevice(ua = '') {
  const browser =
    (/Edg\//.test(ua) && 'Edge') ||
    (/OPR\//.test(ua) && 'Opera') ||
    (/Firefox\//.test(ua) && 'Firefox') ||
    (/Chrome\//.test(ua) && 'Chrome') ||
    (/Safari\//.test(ua) && 'Safari') ||
    (/curl\//.test(ua) && 'curl') ||
    'Unknown browser';
  const os =
    (/Windows/.test(ua) && 'Windows') ||
    (/iPhone|iPad/.test(ua) && 'iOS') ||
    (/Android/.test(ua) && 'Android') ||
    (/Mac OS X/.test(ua) && 'macOS') ||
    (/Linux/.test(ua) && 'Linux') ||
    '';
  return os ? `${browser} on ${os}` : browser;
}

function Profile({ user, refetch }) {
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [saving, setSaving] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || name.trim() === user.name) return;
    setSaving(true);
    const { error } = await authClient.updateUser({ name: name.trim() });
    setSaving(false);
    if (error) return toast(error.message ?? 'Couldn’t save your name.', 'error');
    refetch();
    toast('Name updated');
  };

  return (
    <section className="panel">
      <h2>Profile</h2>
      <form className="form-grid" onSubmit={onSubmit}>
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </label>
        <label className="field">
          <span>Email</span>
          <input value={user.email} readOnly disabled />
        </label>
        <div className="span-2">
          <button type="submit" className="btn btn--ghost" disabled={saving || !name.trim() || name.trim() === user.name}>
            {saving ? 'Saving…' : 'Save name'}
          </button>
        </div>
      </form>
    </section>
  );
}

function Sessions({ currentId }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    const { data, error: err } = await authClient.listSessions();
    if (err) {
      setError(
        err.code === 'SESSION_NOT_FRESH'
          ? 'For your security, sign in again to manage your sessions.'
          : (err.message ?? 'Couldn’t load your sessions.'),
      );
      setSessions([]);
      return;
    }
    setError('');
    // This device first, then most recently active.
    setSessions(
      [...data].sort((a, b) => (b.id === currentId) - (a.id === currentId) || new Date(b.updatedAt) - new Date(a.updatedAt)),
    );
  }, [currentId]);

  useEffect(() => {
    load();
  }, [load]);

  const revoke = async (s) => {
    setBusy(s.id);
    const { error: err } = await authClient.revokeSession({ token: s.token });
    setBusy(null);
    if (err) return toast(err.message ?? 'Couldn’t sign out that device.', 'error');
    toast('Device signed out');
    load();
  };

  const revokeOthers = async () => {
    setBusy('others');
    const { error: err } = await authClient.revokeOtherSessions();
    setBusy(null);
    if (err) return toast(err.message ?? 'Couldn’t sign out other devices.', 'error');
    toast('Signed out of all other devices');
    load();
  };

  const onSignOutEverywhere = async () => {
    if (!window.confirm('Sign out of every device, including this one?')) return;
    setBusy('all');
    await signOutEverywhere();
    toast('Signed out everywhere');
    navigate('/', { replace: true });
  };

  const others = sessions?.filter((s) => s.id !== currentId) ?? [];

  return (
    <section className="panel">
      <h2>Where you’re signed in</h2>
      <p className="muted small">
        Sessions last 7 days and renew while you keep using the store. Sign out any device you don’t recognise.
      </p>
      {!sessions ? (
        <Spinner label="Loading sessions…" />
      ) : error ? (
        <p className="alert">{error}</p>
      ) : (
        <ul className="sessions">
          {sessions.map((s) => {
            const current = s.id === currentId;
            return (
              <li key={s.id} className="session">
                <span className="session__icon" aria-hidden="true">
                  {/Mobile|iPhone|Android/.test(s.userAgent ?? '') ? '📱' : '💻'}
                </span>
                <span className="session__info">
                  <b>
                    {describeDevice(s.userAgent ?? '')}
                    {current && <span className="pill pill--accent session__tag">This device</span>}
                  </b>
                  <span className="muted small">
                    {s.ipAddress ? `${s.ipAddress} · ` : ''}Signed in {dateTime.format(new Date(s.createdAt))} · Last
                    active {dateTime.format(new Date(s.updatedAt))}
                  </span>
                </span>
                {!current && (
                  <button type="button" className="btn btn--ghost" onClick={() => revoke(s)} disabled={busy !== null}>
                    {busy === s.id ? 'Signing out…' : 'Sign out'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="actions">
        {others.length > 0 && (
          <button type="button" className="btn btn--ghost" onClick={revokeOthers} disabled={busy !== null}>
            {busy === 'others' ? 'Signing out…' : 'Sign out all other devices'}
          </button>
        )}
        <button type="button" className="btn btn--ghost danger" onClick={onSignOutEverywhere} disabled={busy !== null}>
          Sign out everywhere
        </button>
      </div>
    </section>
  );
}

function ChangePassword() {
  const toast = useToast();
  const empty = { current: '', next: '', confirm: '', revokeOthers: true };
  const [form, setForm] = useState(empty);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const onChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === 'checkbox' ? checked : value }));
    setError('');
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (form.next.length < 8) return setError('Use at least 8 characters for your new password.');
    if (form.next !== form.confirm) return setError('New passwords don’t match.');
    setSaving(true);
    const { error: err } = await authClient.changePassword({
      currentPassword: form.current,
      newPassword: form.next,
      revokeOtherSessions: form.revokeOthers,
    });
    setSaving(false);
    if (err) {
      return setError(
        err.status === 429 ? 'Too many attempts. Please wait a minute.' : (err.message ?? 'Couldn’t change your password.'),
      );
    }
    setForm(empty);
    toast(form.revokeOthers ? 'Password changed. Other devices were signed out.' : 'Password changed');
  };

  return (
    <section className="panel">
      <h2>Change password</h2>
      <form className="form-grid" onSubmit={onSubmit} noValidate>
        <label className="field span-2">
          <span>Current password</span>
          <input type="password" name="current" value={form.current} onChange={onChange} autoComplete="current-password" />
        </label>
        <label className="field">
          <span>New password</span>
          <input type="password" name="next" value={form.next} onChange={onChange} autoComplete="new-password" />
        </label>
        <label className="field">
          <span>Confirm new password</span>
          <input type="password" name="confirm" value={form.confirm} onChange={onChange} autoComplete="new-password" />
        </label>
        <label className="radio span-2">
          <input type="checkbox" name="revokeOthers" checked={form.revokeOthers} onChange={onChange} />
          Sign out of all other devices
        </label>
        {error && <p className="alert span-2">{error}</p>}
        <div className="span-2">
          <button type="submit" className="btn btn--primary" disabled={saving || !form.current || !form.next}>
            {saving ? 'Changing…' : 'Change password'}
          </button>
        </div>
      </form>
    </section>
  );
}

export default function Account() {
  // RequireAuth guarantees a session here.
  const { data, refetch } = useSession();
  if (!data) return <Spinner />;
  return (
    <>
      <h1 className="page-title">Your account</h1>
      <div className="stack account">
        <Profile user={data.user} refetch={refetch} />
        <Sessions currentId={data.session.id} />
        <ChangePassword />
      </div>
    </>
  );
}
