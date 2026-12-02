import { auth } from '@/lib/auth/server';

// Runs before every page. Neon Auth refreshes the sign-in cookie here, because
// Next.js doesn't allow cookies to change while a page is being built (that
// caused the "This page couldn't load" error). Signed-out visitors to private
// pages are sent to the sign-in page.
export default auth.middleware({
  loginUrl: '/auth/sign-in',
  publicRoutes: [
    '/',
    '/auth/sign-in',
    '/auth/sign-up',
    '/auth/verify',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/icon.svg',
    '/apple-icon.png',
  ],
});

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
