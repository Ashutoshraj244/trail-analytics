import { allowAuthAttempt, createAccount, readCredentials } from '@/lib/accounts';

export async function POST(request) {
  const origin = new URL(process.env.NEXTAUTH_URL || request.url).origin;
  if (request.headers.get('origin') !== origin) {
    return Response.json({ message: 'Registration must start from this site.' }, { status: 403 });
  }

  const credentials = readCredentials(await request.json().catch(() => null));
  if (!credentials) {
    return Response.json({ message: 'Enter a valid email and a password of 12 to 128 characters.' }, { status: 400 });
  }
  if (!allowAuthAttempt('register', credentials.email)) {
    return Response.json({ message: 'Too many attempts. Wait a few minutes and try again.' }, { status: 429 });
  }

  await createAccount(credentials);
  return Response.json({ success: true });
}
