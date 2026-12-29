import { AppDownloadCard, DRIVER_APP, OWNER_APP } from '@/features/app-downloads';

const OWNER_POINTS = [
  'Every vehicle on the map, live',
  'Trips, bills, loans and papers',
  'Orders, bookings and sellers',
];
const DRIVER_POINTS = [
  'Scan the code on the vehicle and the owner approves',
  'Trips, papers and expenses on the road',
  'Share a ride live with your family',
];

/** Both phone apps, to download without an account. */
export function AppsPage() {
  return (
    <div className="px-gutter py-[clamp(40px,6vw,84px)]">
      <div className="mx-auto max-w-6xl">
        <h1 className="display-title">Get the Vahak apps</h1>
        <p className="mt-4 max-w-2xl text-pretty text-[17px] leading-relaxed text-muted-foreground">
          Open this page on your Android phone and tap Download. The apps come straight from us and
          not from the Play Store, so your phone will ask you to allow it once.
        </p>
        <div className="mt-9 grid gap-4 md:grid-cols-2">
          <AppDownloadCard app={OWNER_APP} points={OWNER_POINTS} />
          <AppDownloadCard app={DRIVER_APP} points={DRIVER_POINTS} />
        </div>
      </div>
    </div>
  );
}

export default AppsPage;
