import * as React from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/features/auth/auth-context';
import { safeNextPath } from '@/features/auth-views';
import { FestiveBand, FestiveWish } from '@/features/festive';
import { useT } from '@/features/i18n';
import { LEGAL_LINKS } from '@/features/legal/legal-links';
import { useLightPage } from '@/features/theme/theme-context';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/common/states';
import { SplashScreen, useHoldBootSplash } from '@/components/common/splash';
import { usePreloadWhenIdle } from '@/lib/lazy-with-preload';
import { ForgotPasswordPage, LoginPage, RegisterPage } from '@/pages/lazy-pages';
import { PublicHeader } from '../public/public-header';
import { AuthStage } from './auth-stage';

/** The pages these forms link to, fetched while one of them is being filled. */
const NEXT_PAGES = [LoginPage, RegisterPage, ForgotPasswordPage];

/** A form still downloading: behind the boot splash the first time, a spinner after. */
function FormLoading() {
  const holdingBoot = useHoldBootSplash();
  return holdingBoot ? null : <LoadingState className="min-h-[320px]" />;
}

/** Out to the website, in whatever room the phone has. */
function BackToWebsite() {
  const t = useT();
  return (
    <Button variant="stage" size="bar" asChild>
      <a href="/" aria-label={t('Back to the website')}>
        <span className="hidden sm:inline">{t('Back to the website')}</span>
        <span className="hidden min-[390px]:inline sm:hidden">{t('Back')}</span>
        <ArrowLeft className="min-[390px]:hidden" aria-hidden />
      </a>
    </Button>
  );
}

/**
 * The frame of every account page: signing in, registering, resetting a
 * password, and a Saarthi Rahi joining with their GODID. Somebody already
 * signed in is sent on to `?next=` or their home.
 */
export function AuthLayout() {
  const { status } = useAuth();
  const { pathname, search } = useLocation();
  const t = useT();
  usePreloadWhenIdle(NEXT_PAGES);
  useLightPage();

  if (status === 'loading') return <SplashScreen />;
  if (status === 'authenticated') {
    return <Navigate to={safeNextPath(new URLSearchParams(search).get('next')) ?? '/'} replace />;
  }

  return (
    <div className="min-h-svh bg-card">
      <PublicHeader>
        <BackToWebsite />
      </PublicHeader>

      <div className="auth-frame">
        <AuthStage />

        <main className="relative flex flex-col bg-card px-[clamp(18px,4.4vw,72px)] pb-11 pt-[30px] text-foreground min-[961px]:py-[clamp(28px,4vw,60px)]">
          {/* On a festival day, the garland hangs across the top of the page. */}
          <FestiveBand className="pointer-events-none absolute inset-x-0 top-0" />

          <div className="m-auto w-full max-w-[500px]">
            {/* The phone's stage has no words, so the wish sits over the form. */}
            <FestiveWish tone="light" size="sm" className="mb-5 min-[961px]:hidden" />
            <React.Suspense fallback={<FormLoading />}>
              <div key={pathname} className="animate-slide-up-fade">
                <Outlet />
              </div>
            </React.Suspense>

            {/* The legal documents belong here as well as in the footer of the
                website: joining is where somebody agrees to them. */}
            <footer className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-4 text-[13px] text-muted-foreground">
              <span>© {new Date().getFullYear()} VorldX Saarthi</span>
              {LEGAL_LINKS.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
                >
                  {t(link.label)}
                </Link>
              ))}
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}
