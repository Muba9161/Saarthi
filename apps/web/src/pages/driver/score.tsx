import { useQuery } from '@tanstack/react-query';
import { Feature } from '@saarthi/shared';
import { api } from '@/lib/api-client';
import type { DriverScoreDetail } from '@/lib/api-types';
import { useAuth } from '@/features/auth/auth-context';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, FeatureLockedState, LoadingState } from '@/components/common/states';
import { ScoreBreakdown } from '@/features/drivers/score-breakdown';
import { BadgeGallery } from '@/features/drivers/rewards/badge-gallery';
import type { AchievementState } from '@/features/drivers/rewards/badge-medallion';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { SectionHeader } from '@/components/common/page-header';

export function DriverScorePage() {
  const { session, hasFeature } = useAuth();
  const driverId = session?.driver?.id;

  const score = useQuery({
    queryKey: ['driver', driverId, 'score'],
    queryFn: () => api.get<DriverScoreDetail>(`/drivers/${driverId}/score`),
    enabled: Boolean(driverId) && hasFeature(Feature.DRIVER_SCORING),
  });

  const achievements = useQuery({
    queryKey: ['driver', driverId, 'achievements'],
    queryFn: () => api.get<AchievementState[]>(`/drivers/${driverId}/achievements`),
    enabled: Boolean(driverId) && hasFeature(Feature.DRIVER_ACHIEVEMENTS),
  });

  if (!driverId)
    return (
      <EmptyState
        title="No driver profile"
        description="This account is not linked to a driver profile."
      />
    );
  if (!hasFeature(Feature.DRIVER_SCORING)) {
    return (
      <div className="space-y-5">
        <PageHeader title="My score" />
        <FeatureLockedState feature="Driver scoring" featureKey={Feature.DRIVER_SCORING} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="My score"
        description="Every point is explained - nothing is hidden from you."
      />
      {score.isLoading ? (
        <LoadingState />
      ) : score.data ? (
        <ScoreBreakdown score={score.data} driverId={driverId} />
      ) : null}
      {hasFeature(Feature.DRIVER_ACHIEVEMENTS) ? (
        <Card>
          <CardHeader className="pb-3">
            <SectionHeader
              title="My badges"
              description="Earned from what you actually did on the road. Tap one to see how."
            />
          </CardHeader>
          <CardContent className="pt-0">
            {achievements.isLoading ? (
              <LoadingState />
            ) : (
              <BadgeGallery achievements={achievements.data ?? []} />
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export default DriverScorePage;
