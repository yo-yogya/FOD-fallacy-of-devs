import { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import CredentialsProvider from 'next-auth/providers/credentials';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? '';
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? '';
export const isGoogleOAuthConfigured = Boolean(googleClientId && googleClientSecret);

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      id: 'guest',
      name: 'Guest',
      credentials: {
        displayName: { label: 'Display Name', type: 'text' },
      },
      async authorize(credentials) {
        if (!credentials?.displayName) return null;
        const guestId = `guest_${randomUUID()}`;
        return {
          id: guestId,
          name: credentials.displayName,
          email: `${guestId}@guest.fod.com`,
          image: `https://api.dicebear.com/7.x/pixel-art/svg?seed=${encodeURIComponent(credentials.displayName)}`,
        };
      },
    }),
    ...(isGoogleOAuthConfigured
      ? [
          GoogleProvider({
            clientId: googleClientId,
            clientSecret: googleClientSecret,
          }),
        ]
      : []),
    CredentialsProvider({
      name: 'Email',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;
        try {
          const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
          const res = await fetch(`${apiUrl}/auth/login-email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: credentials.email, password: credentials.password }),
          });
          if (!res.ok) return null;
          const data = await res.json() as { sub: string; name: string; email: string; picture: string };
          return { id: data.sub, name: data.name, email: data.email, image: data.picture };
        } catch {
          return null;
        }
      },
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60,
  },
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account) {
        token.provider = account.provider;
      }
      if (account?.provider === 'google' && profile) {
        const googleSub = profile.sub ?? token.sub ?? '';
        const rawEmail = profile.email ?? token.email ?? '';
        const rawName = profile.name ?? token.name ?? '';
        const rawPicture =
          (profile as { picture?: string }).picture ??
          (typeof token.picture === 'string' ? token.picture : '');
        const emailVerified = (profile as { email_verified?: boolean }).email_verified !== false;

        try {
          const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
          const assertion = jwt.sign(
            {
              purpose: 'oauth-sync',
              sub: googleSub,
              email: rawEmail,
              name: rawName,
              picture: rawPicture,
              emailVerified,
            },
            process.env.NEXTAUTH_SECRET!,
            { algorithm: 'HS256', expiresIn: '2m' }
          );
          const res = await fetch(`${apiUrl}/auth/oauth-sync`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${assertion}`,
            },
            body: '{}',
          });
          if (res.ok) {
            const synced = (await res.json()) as {
              sub: string;
              name?: string;
              email?: string;
              picture?: string;
            };
            token.sub = synced.sub;
            token.name = synced.name ?? rawName;
            token.email = synced.email ?? rawEmail;
            token.picture = synced.picture || rawPicture;
          } else {
            token.sub = googleSub;
            token.picture = rawPicture;
          }
        } catch {
          token.sub = googleSub;
          token.picture = rawPicture;
        }
      } else if (account && profile) {
        token.sub = profile.sub ?? token.sub;
        token.picture = (profile as { picture?: string }).picture ?? token.picture;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const user = session.user as { id?: string; provider?: string };
        user.id = token.sub ?? '';
        user.provider = typeof token.provider === 'string' ? token.provider : undefined;
      }
      const accessToken = jwt.sign(
        {
          sub: token.sub,
          name: token.name,
          email: token.email,
          picture: token.picture,
        },
        process.env.NEXTAUTH_SECRET!,
        { algorithm: 'HS256', expiresIn: '7d' }
      );
      (session as { accessToken?: string }).accessToken = accessToken;
      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
};
