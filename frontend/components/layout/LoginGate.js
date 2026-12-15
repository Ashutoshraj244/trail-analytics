'use client';

import { useEffect, useRef, useState } from 'react';
import { useAccount } from '@/components/providers/AccountProvider';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { endpoints } from '@/services/api';

export function LoginGate({ children }) {
  const { account, pending } = useAccount();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), 1000);
    return () => window.clearTimeout(timer);
  }, []);

  return <>{children}{waited && !pending && !account && <LoginDialog />}</>;
}

function LoginDialog() {
  const dialog = useRef(null);
  const { login, error: connectionError, retry } = useAccount();
  const [registering, setRegistering] = useState(false);
  const [google, setGoogle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    endpoints.authOptions().then(options => setGoogle(options.google)).catch(() => {});
    const url = new URL(window.location.href);
    const failure = url.searchParams.get('login');
    if (failure) {
      setError(failure === 'existing-account' ? 'Use the original sign-in method for this email.' : 'Google sign-in did not finish.');
      url.searchParams.delete('login');
      window.history.replaceState(window.history.state, '', url);
    }
    return () => modal.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (registering) {
        await endpoints.register(input);
        setRegistering(false);
        setMessage('You can now sign in with your email and password.');
      } else {
        await login(input);
      }
    } catch (failure) {
      setError(failure.response?.data?.message || 'Could not connect. Try again.');
    } finally { setBusy(false); }
  }

  async function googleLogin() {
    setBusy(true);
    setError('');
    try { window.location.assign(await endpoints.google()); } catch {
      setError('Could not start Google sign-in.');
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="login-title" onCancel={event => event.preventDefault()}
    className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl border border-border bg-surface p-6 text-ink shadow-2xl backdrop:bg-canvas/60 backdrop:backdrop-blur-md sm:p-8">
    <h2 id="login-title" className="font-display text-2xl font-semibold">
      {registering ? 'Create your Trail account' : 'Sign in to Trail'}
    </h2>
    {connectionError && <p className="mt-3 text-sm text-rose">Account service unavailable. <button onClick={() => retry()} className="underline">Retry</button></p>}
    <form onSubmit={submit} className="mt-5 space-y-4">
      {registering && <label className="block space-y-2 text-sm">Name<Input name="name" autoComplete="name" maxLength={100} required /></label>}
      <label className="block space-y-2 text-sm">Email<Input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      <label className="block space-y-2 text-sm">
        Password
        <Input key={String(registering)} name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'}
          minLength={12} maxLength={72} required />
      </label>
      {registering && <p className="text-xs text-muted">Use at least 12 characters.</p>}
      {message && <p role="status" className="text-sm text-teal">{message}</p>}
      {error && <p role="alert" className="text-sm text-rose">{error}</p>}
      <Button type="submit" variant="primary" className="w-full" disabled={busy}>{registering ? 'Create account' : 'Sign in'}</Button>
      {google && <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={googleLogin}>Continue with Google</Button>}
      <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={() => {
        setError('');
        setMessage('');
        setRegistering(!registering);
      }}>{registering ? 'Back to sign in' : 'Create an account'}</Button>
    </form>
  </dialog>;
}
