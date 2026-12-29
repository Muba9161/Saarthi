import { useT } from '@/features/i18n';
import { DailyBriefList } from '@/features/ai/daily-brief-list';
import { Headlines } from '@/features/news/headlines-panel';
import { BentoPanel } from '@/components/common/bento';

/** What was counted this morning from the account's own records, then the news. */
export function MorningPanel({ showsBrief }: { showsBrief: boolean }) {
  const t = useT();

  return (
    <BentoPanel
      span={3}
      medium={12}
      title={showsBrief ? t('Counted this morning') : t('Latest headlines')}
    >
      {showsBrief ? <DailyBriefList /> : null}
      <Headlines {...(showsBrief ? { title: t('Latest headlines') } : {})} />
    </BentoPanel>
  );
}
