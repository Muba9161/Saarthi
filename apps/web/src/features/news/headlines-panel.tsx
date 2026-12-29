import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { RotateCw } from 'lucide-react';
import {
  NewsAudience,
  relativeTimeFrom,
  type NewsFeedView,
  type NewsLanguage,
} from '@saarthi/shared';
import { api } from '@/lib/api-client';
import { useLocale, useT } from '@/features/i18n';
import { BentoPanel } from '@/components/common/bento';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * The latest industry headlines for this account, from publishers' own feeds.
 *
 * Which headlines is decided by the server from the account; this only picks
 * the language. Each headline opens the article on the publisher's site,
 * because the article is theirs: Saarthi shows the headline and where it is from.
 */

const AUDIENCE_LABEL: Record<NewsAudience, string> = {
  [NewsAudience.DRIVER]: 'For drivers',
  [NewsAudience.FLEET]: 'For fleet owners',
  [NewsAudience.TRAVEL]: 'For tour and taxi operators',
  [NewsAudience.SHIPPER]: 'For shippers',
  [NewsAudience.SUPPLIER]: 'For suppliers',
  [NewsAudience.ASSOCIATION]: 'For truck associations',
  [NewsAudience.PERSONAL]: 'For vehicle owners',
};

/** Shown in their own script, so each is findable whatever the screen's language. */
const LANGUAGE_NAME: Record<NewsLanguage, string> = { en: 'English', hi: 'हिंदी' };

const STORAGE_KEY = 'saarthi.headlines.language';
/** Five is what fits beside a neighbouring panel without scrolling. */
const SHOWN = 5;

/** The reader's last choice, else Hindi for a Hindi screen, else English. */
function useHeadlineLanguage(): [NewsLanguage, (language: NewsLanguage) => void] {
  const { locale } = useLocale();
  const [chosen, setChosen] = React.useState<NewsLanguage | null>(() => {
    const stored = typeof window === 'undefined' ? null : window.localStorage.getItem(STORAGE_KEY);
    return stored === 'en' || stored === 'hi' ? stored : null;
  });
  const choose = React.useCallback((language: NewsLanguage) => {
    setChosen(language);
    window.localStorage.setItem(STORAGE_KEY, language);
  }, []);
  return [chosen ?? (locale === 'hi' ? 'hi' : 'en'), choose];
}

/** The latest headlines in the reader's choice of language, for any panel. */
export function Headlines({ title }: { title?: string }): React.ReactElement {
  const t = useT();
  const [language, setLanguage] = useHeadlineLanguage();

  const feed = useQuery({
    queryKey: ['news', 'headlines', language],
    queryFn: () => api.get<NewsFeedView>('/news/headlines', { lang: language, limit: SHOWN }),
    // The server refreshes every half hour; asking more often finds nothing new.
    staleTime: 10 * 60_000,
  });

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-1 pt-3.5">
        <div className="text-sm text-muted-foreground">
          {title ? <h3 className="font-semibold">{title}</h3> : null}
          <p>
            {feed.data
              ? t(AUDIENCE_LABEL[feed.data.audience])
              : t('From the publishers. Opens on their site.')}
          </p>
        </div>
        <div role="group" aria-label={t('Headlines language')} className="flex">
          {(Object.keys(LANGUAGE_NAME) as NewsLanguage[]).map((code) => (
            <button
              key={code}
              type="button"
              lang={code}
              aria-pressed={code === language}
              onClick={() => setLanguage(code)}
              className={cn(
                'min-h-9 px-2.5 text-sm font-semibold transition-colors duration-200',
                code === language
                  ? 'bg-secondary text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {LANGUAGE_NAME[code]}
            </button>
          ))}
        </div>
      </div>

      {feed.isLoading ? (
        <HeadlineSkeletons />
      ) : feed.isError ? (
        <div className="space-y-3 py-3">
          <p className="text-[15px] text-muted-foreground">{t('Headlines could not be loaded.')}</p>
          <Button variant="secondary" onClick={() => void feed.refetch()}>
            <RotateCw aria-hidden />
            <span>{t('Try again')}</span>
          </Button>
        </div>
      ) : (feed.data?.items.length ?? 0) === 0 ? (
        <p className="py-3 text-[15px] text-muted-foreground">
          {t('No headlines right now. They refresh every half hour.')}
        </p>
      ) : (
        <ul lang={language}>
          {feed.data!.items.map((item) => (
            <li key={item.id}>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="group -mx-3 block px-3 py-2 transition-colors duration-200 hover:bg-secondary focus-visible:ring-inset focus-visible:ring-offset-0"
              >
                <span className="line-clamp-2 text-[15px] font-medium leading-snug">
                  {item.title}
                </span>
                <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                  {item.publishedAt
                    ? `${item.sourceName}, ${relativeTimeFrom(item.publishedAt)}`
                    : item.sourceName}
                </span>
                <span className="sr-only">{t('opens in a new tab')}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The headlines as a tile of their own. `rows` lets it stand beside two stacked tiles. */
export function HeadlinesPanel({
  span = 6,
  rows = 1,
}: {
  span?: 6 | 12;
  rows?: 1 | 2;
}): React.ReactElement {
  const t = useT();
  return (
    <BentoPanel span={span} rows={rows} title={t('Latest headlines')} bodyClassName="max-h-[28rem]">
      <Headlines />
    </BentoPanel>
  );
}

function HeadlineSkeletons(): React.ReactElement {
  return (
    <div aria-hidden>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="space-y-2 py-3">
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}
