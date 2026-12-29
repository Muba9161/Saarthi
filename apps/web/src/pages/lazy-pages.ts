import { lazyWithPreload } from '@/lib/lazy-with-preload';

/**
 * The account pages: code-split, and fetched ahead of time because each links
 * to the others.
 *
 * Kept apart from the router so the frame around them can import these without
 * an import cycle through it.
 */
export const LoginPage = lazyWithPreload(() => import('@/pages/auth/login'));
export const RegisterPage = lazyWithPreload(() => import('@/pages/auth/register'));
export const ForgotPasswordPage = lazyWithPreload(() => import('@/pages/auth/forgot-password'));
export const ResetPasswordPage = lazyWithPreload(() => import('@/pages/auth/reset-password'));
