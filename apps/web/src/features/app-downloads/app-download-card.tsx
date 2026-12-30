import { useQuery } from '@tanstack/react-query';
import { Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { apkMegabytes, publicAppDownloadUrl, publicAppQuery, type PublicApp } from './public-apps';

/**
 * One phone app and its download.
 *
 * The button appears only once a published build is confirmed: one that fails
 * is worse than a line saying there is nothing to download yet.
 */
export function AppDownloadCard({ app, points }: { app: PublicApp; points: readonly string[] }) {
  const release = useQuery(publicAppQuery(app));

  return (
    <article className="flex flex-col border-t-4 border-primary bg-card p-[clamp(20px,3vw,36px)]">
      <p className="text-[15px] font-semibold text-accent">{app.role}</p>
      <h2 className="mt-1 text-[clamp(24px,2.4vw,34px)] font-bold leading-tight tracking-[-0.04em]">
        {app.name}
      </h2>
      <ul className="mb-7 mt-4 divide-y divide-border border-y border-border text-[17px]">
        {points.map((point) => (
          <li key={point} className="py-3">
            {point}
          </li>
        ))}
      </ul>

      <div className="mt-auto">
        {release.isPending ? (
          <Skeleton className="h-[54px] w-full" role="status" aria-label="Checking for the app" />
        ) : release.isError ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[15px]">We could not check for this app just now.</p>
            <Button variant="outline" onClick={() => void release.refetch()}>
              <RefreshCw />
              Try again
            </Button>
          </div>
        ) : release.data ? (
          <>
            <Button size="xl" asChild className="w-full">
              {/* A plain link, so the phone's own download manager shows the
                  progress. The server names the file after its version. */}
              <a href={publicAppDownloadUrl(app)} download>
                <Download />
                Download {app.name}
              </a>
            </Button>
            {/* Side by side, the same room under each button keeps the buttons level. */}
            <p className="mt-3 text-sm text-muted-foreground md:min-h-[60px] lg:min-h-10">
              Version {release.data.versionName}, {apkMegabytes(release.data.sizeBytes)} MB. Android
              8 and later.
              {app.installedAs ? ` Your phone will show it as ${app.installedAs}.` : null}
            </p>
          </>
        ) : (
          <p className="text-[15px] font-medium">Not ready to download yet.</p>
        )}
      </div>
    </article>
  );
}
