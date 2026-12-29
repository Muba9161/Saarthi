import type * as React from 'react';
import { BrandLockup } from '@/components/common/logo';
import { LanguageMenu } from '@/features/i18n';

/**
 * The bar over every page of the app that needs no account. The logo leads to
 * the public website, which is a static page of its own, so it is a real page
 * load rather than a route.
 */
export function PublicHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 flex h-header items-center gap-3 border-b border-white/15 bg-[#262626] px-gutter text-white max-[400px]:gap-2 print:hidden">
      <a href="/" aria-label="VorldX Vahak">
        <BrandLockup />
      </a>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {/* On every page: somebody who cannot read it needs this control
            before they reach the rest. */}
        <LanguageMenu triggerClassName="size-[46px] text-white hover:bg-white hover:text-[#170900]" />
        {children}
      </div>
    </header>
  );
}
