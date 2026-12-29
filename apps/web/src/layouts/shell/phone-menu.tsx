import { AppearanceMenu } from '@/features/theme/appearance-menu';
import { LanguageMenu, useT } from '@/features/i18n';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { OrganizationSwitcher } from '../organization-switcher';
import { MarketplaceButton } from './shell-header';
import { SideMenu } from './side-menu';

/**
 * The menu on a phone or tablet: it covers the page under the header, and
 * carries the header controls a phone's header has no room for.
 */
export function PhoneMenu({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        aria-describedby={undefined}
        overlayClassName="top-header bg-transparent"
        className="bottom-0 top-header h-auto w-full gap-0 border-0 bg-sidebar p-0 shadow-none sm:max-w-none"
      >
        <SheetTitle className="sr-only">{t('Menu')}</SheetTitle>
        <div className="flex min-h-[60px] shrink-0 items-center gap-1 border-b border-sidebar-border pl-gutter pr-14 md:hidden">
          <OrganizationSwitcher className="mr-auto min-w-0" />
          <MarketplaceButton />
          <LanguageMenu />
          <AppearanceMenu />
        </div>
        <div className="min-h-0 flex-1">
          <SideMenu onNavigate={() => onOpenChange(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
