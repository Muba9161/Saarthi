import { Link } from 'react-router-dom';
import { BrandLockup } from '@/components/common/logo';
import { useT } from '@/features/i18n';
import { LEGAL_LINKS } from '@/features/legal/legal-links';
import { SITE } from '@/features/seo';

const SOCIAL_LINKS = [
  { href: SITE.social.instagram, label: 'Instagram' },
  { href: SITE.social.youtube, label: 'YouTube' },
];

/** The footer of the pages that need no account: a short form of the website's. */
export function PublicFooter() {
  const t = useT();

  return (
    <footer className="bg-[#1c1b1b] text-white print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-6 px-gutter py-10">
        <a href="/" aria-label="VorldX Vahak">
          <BrandLockup />
        </a>
        <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[15px] font-medium [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:underline-offset-4 hover:[&_a]:underline">
          <li>
            <Link to="/apps">{t('Get the apps')}</Link>
          </li>
          {LEGAL_LINKS.map((link) => (
            <li key={link.to}>
              <Link to={link.to}>{t(link.label)}</Link>
            </li>
          ))}
          {SOCIAL_LINKS.map((link) => (
            <li key={link.href}>
              <a href={link.href} target="_blank" rel="noreferrer noopener">
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
      <p className="bg-primary px-gutter py-3.5 text-sm font-medium text-primary-foreground">
        © {new Date().getFullYear()} VorldX. Made in India for Indian roads.
      </p>
    </footer>
  );
}
