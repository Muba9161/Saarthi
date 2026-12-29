import { LayoutDashboard, LogIn, type LucideIcon } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import { AuthLink } from '@/features/auth-views';
import { useAuth } from '@/features/auth/auth-context';
import { useT } from '@/features/i18n';
import { Button } from '@/components/ui/button';
import { PublicFooter } from './public-footer';
import { PublicHeader } from './public-header';

/**
 * The frame of the pages anybody can open without an account.
 *
 * `footer` is off for a page opened from a scanned sticker or a shared ride:
 * the person came for one answer, and it should be the whole screen.
 */
export function PublicLayout({ footer = true }: { footer?: boolean }) {
  const { status } = useAuth();
  const t = useT();

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <PublicHeader>
        <Button variant="stage" size="bar" asChild>
          {status === 'authenticated' ? (
            <Link to="/">
              <BarLabel icon={LayoutDashboard}>{t('Dashboard')}</BarLabel>
            </Link>
          ) : (
            <AuthLink view="sign-in">
              <BarLabel icon={LogIn}>{t('Sign in')}</BarLabel>
            </AuthLink>
          )}
        </Button>
      </PublicHeader>
      <main className="flex-1">
        <Outlet />
      </main>
      {footer ? <PublicFooter /> : null}
    </div>
  );
}

/**
 * A button's words where the bar has room for them, its icon on a phone. The
 * logo keeps its full width there, and these words are longer in some languages.
 */
function BarLabel({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <>
      <Icon className="size-5 sm:hidden" aria-hidden />
      <span className="max-sm:sr-only">{children}</span>
    </>
  );
}
