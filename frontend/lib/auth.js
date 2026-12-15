import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider from 'next-auth/providers/google';
import { allowAuthAttempt, readCredentials, verifyAccount } from './accounts';

const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const authOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt', maxAge: 7 * 24 * 60 * 60 },
  pages: { signIn: '/', error: '/' },
  providers: [
    CredentialsProvider({
      name: 'Email and password',
      credentials: { email: { type: 'email' }, password: { type: 'password' } },
      async authorize(input) {
        const credentials = readCredentials(input);
        if (!credentials || !allowAuthAttempt('login', credentials.email)) return null;
        return verifyAccount(credentials);
      }
    }),
    ...(googleConfigured ? [GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET
    })] : [])
  ],
  callbacks: {
    signIn({ account, profile }) {
      return account?.provider !== 'google' || profile?.email_verified === true;
    }
  }
};
