import { AppDownloadCard, VAHAK_APP } from '@/features/app-downloads';

const VAHAK_POINTS = [
  'Every vehicle on the map, live',
  'Trips, bills, loans and papers',
  'Orders, bookings and sellers',
  'Scan a vehicle and drive, when you are the one at the wheel',
  'Share a ride live with your family',
];

/** The one phone app, to download without an account. */
export function AppsPage() {
  return (
    <div className="px-gutter py-[clamp(40px,6vw,84px)]">
      <div className="mx-auto max-w-6xl">
        <h1 className="display-title">Get the Vahak app</h1>
        <p className="mt-4 max-w-2xl text-pretty text-[17px] leading-relaxed text-muted-foreground">
          Owners and drivers use the same app — sign in and it opens to your screens. Open this page
          on your Android phone and tap Download. The app comes straight from us and not from the
          Play Store, so your phone will ask you to allow it once.
        </p>
        <div className="mt-9 max-w-xl">
          <AppDownloadCard app={VAHAK_APP} points={VAHAK_POINTS} />
        </div>
      </div>
    </div>
  );
}

export default AppsPage;
