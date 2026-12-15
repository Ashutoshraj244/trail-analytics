'use client';

import { useEffect, useRef, useState } from 'react';
import { getProviders, signIn, useSession } from 'next-auth/react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { clearDashboardTokens } from '@/services/dashboardAccess';

export function LoginGate({ children }) {
  const { status } = useSession();
  const queryClient = useQueryClient();
  const [delayPassed, setDelayPassed] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDelayPassed(true), 1000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (status === 'unauthenticated') {
      clearDashboardTokens();
      queryClient.clear();
    }
  }, [status, queryClient]);

  return <>
    {children}
    {delayPassed && status === 'unauthenticated' && <LoginDialog />}
  </>;
}

function LoginDialog() {
  const dialog = useRef(null);
  const [registering, setRegistering] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    getProviders().then(providers => setGoogleEnabled(Boolean(providers?.google)));
    if (new URLSearchParams(window.location.search).has('error')) {
      setError('Google sign-in did not finish. Try again or use your email.');
    }
    return () => modal.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = form.get('email');
    const password = form.get('password');
    setPending(true);
    setError('');
    try {
      if (registering) {
        const reply = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        if (!reply.ok) {
          const body = await reply.json().catch(() => ({}));
          setError(body.message || 'Could not create your account. Try again.');
          return;
        }
      }
      const result = await signIn('credentials', { email, password, redirect: false });
      if (!result?.ok || result.error) setError('Could not sign in. Check your email and password or try again later.');
    } catch {
      setError('Could not connect. Try again.');
    } finally {
      setPending(false);
    }
  }

  async function googleSignIn() {
    setPending(true);
    setError('');
    try {
      await signIn('google', { callbackUrl: window.location.pathname });
    } catch {
      setError('Could not start Google sign-in. Try again.');
      setPending(false);
    }
  }

  return <dialog
    ref={dialog}
    aria-labelledby="login-title"
    onCancel={event => event.preventDefault()}
    className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl border border-border bg-surface p-6 text-ink shadow-2xl backdrop:bg-canvas/60 backdrop:backdrop-blur-md sm:p-8"
  >
    <h2 id="login-title" className="font-display text-2xl font-semibold">
      {registering ? 'Create your Trail account' : 'Sign in to Trail'}
    </h2>
    <form onSubmit={submit} className="mt-5 space-y-4">
      <label className="block space-y-2 text-sm">
        <span>Email</span>
        <Input name="email" type="email" autoComplete="email" maxLength={254} required />
      </label>
      <label className="block space-y-2 text-sm">
        <span>Password</span>
        <Input name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'}
          minLength={12} maxLength={128} required aria-describedby={registering ? 'password-length' : undefined} />
      </label>
      {registering && <p id="password-length" className="text-xs text-muted">Use at least 12 characters.</p>}
      {error && <p role="alert" className="text-sm text-rose">{error}</p>}
      <Button type="submit" variant="primary" className="w-full" disabled={pending}>
        {registering ? 'Create account' : 'Sign in'}
      </Button>
      <Button type="button" variant="outline" className="w-full" onClick={googleSignIn} disabled={pending || !googleEnabled}
        title={googleEnabled ? undefined : 'Google sign-in is not configured'}>
        Continue with Google
      </Button>
      <Button type="button" variant="ghost" className="w-full" disabled={pending} onClick={() => {
        setError('');
        setRegistering(!registering);
      }}>
        {registering ? 'Back to sign in' : 'Create an account'}
      </Button>
    </form>
  </dialog>;
}
