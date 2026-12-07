import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Newspaper, RotateCw } from 'lucide-react';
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
/** One column at half the board: five is what fits beside its neighbour without scrolling. */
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

/**
 * A tile for a `BentoGrid`: half the board by default, in the first row, so the
 * news is read beside the page's own first tile rather than after everything.
 * `rows` lets it stand beside two stacked tiles.
 */
export function HeadlinesPanel({
  span = 6,
  rows = 1,
}: {
  span?: 6 | 12;
  rows?: 1 | 2;
}): React.ReactElement {
  const t = useT();
  const [language, setLanguage] = useHeadlineLanguage();

  const feed = useQuery({
    queryKey: ['news', 'headlines', language],
    queryFn: () => api.get<NewsFeedView>('/news/headlines', { lang: language, limit: SHOWN }),
    // The server refreshes every half hour; asking more often finds nothing new.
    staleTime: 10 * 60_000,
  });

  return (
    <BentoPanel
      span={span}
      rows={rows}
      title={
        <span className="inline-flex items-center gap-2">
          <Newspaper className="size-4 text-muted-foreground" aria-hidden />
          <span>{t('Latest headlines')}</span>
        </span>
      }
      description={
        feed.data
          ? t(AUDIENCE_LABEL[feed.data.audience])
          : t('From the publishers. Opens on their site.')
      }
      actions={
        <Tabs value={language} onValueChange={(value) => setLanguage(value as NewsLanguage)}>
          <TabsList aria-label={t('Headlines language')}>
            {(Object.keys(LANGUAGE_NAME) as NewsLanguage[]).map((code) => (
              <TabsTrigger key={code} value={code} lang={code}>
                {LANGUAGE_NAME[code]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      }
      bodyClassName="max-h-[28rem]"
    >
      {feed.isLoading ? (
        <HeadlineSkeletons />
      ) : feed.isError ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <p className="text-sm text-muted-foreground">{t('Headlines could not be loaded.')}</p>
          <Button
            variant="secondary"
            size="sm"
            className="gap-1.5"
            onClick={() => void feed.refetch()}
          >
            <RotateCw className="size-3.5" aria-hidden />
            <span>{t('Try again')}</span>
          </Button>
        </div>
      ) : (feed.data?.items.length ?? 0) === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {t('No headlines right now. They refresh every half hour.')}
        </p>
      ) : (
        <ul className="space-y-0.5" lang={language}>
          {feed.data!.items.map((item) => (
            <li key={item.id} className="border-b border-border/60 last:border-0">
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className={cn(
                  'group flex items-start gap-3 rounded-lg px-1 py-2.5 transition-colors',
                  'hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-medium leading-snug group-hover:text-primary">
                    {item.title}
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {item.publishedAt
                      ? `${item.sourceName} · ${relativeTimeFrom(item.publishedAt)}`
                      : item.sourceName}
                  </span>
                </span>
                <ArrowUpRight
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none motion-reduce:group-hover:transform-none"
                  aria-hidden
                />
                <span className="sr-only">{t('opens in a new tab')}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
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
