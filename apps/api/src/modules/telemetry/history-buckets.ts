import { type Prisma, prisma } from '../../database/prisma';

/**
 * A reading as the multi-device merge loads it: with its fault codes, and the
 * role of the device that sent it, which decides whose signal strength and
 * temperature stand for the vehicle.
 */
export const MERGEABLE_READING = {
  diagnostics: true,
  device: { select: { role: true } },
} satisfies Prisma.TelemetryReadingInclude;

export type MergeableReading = Prisma.TelemetryReadingGetPayload<{
  include: typeof MERGEABLE_READING;
}>;

/**
 * How many single-row lookups one sampled page runs at a time, so a page of
 * two hundred intervals cannot take every connection in the pool at once.
 */
const LOOKUP_BATCH_SIZE = 8;

/** Run `lookup` over `items`, a few at a time. */
async function inBatches<T, R>(items: readonly T[], lookup: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += LOOKUP_BATCH_SIZE) {
    results.push(...(await Promise.all(items.slice(start, start + LOOKUP_BATCH_SIZE).map(lookup))));
  }
  return results;
}

/**
 * Sampled history: one slot per interval, chosen before paginating.
 *
 * History used to fetch a page of raw rows and then keep one per interval. With
 * a phone and an OBD unit each posting every five seconds, a 50-row page spans
 * about two minutes, so "sampled every five minutes" came back as one or two
 * rows — usually a phone frame, with every engine column blank.
 *
 * Here a page is `pageSize` consecutive interval slots, counted back from the
 * newest matching reading, so it spans the same stretch of time however many
 * devices report and however often. A slot nothing was recorded in is left out
 * rather than padded, so a page can hold fewer than `pageSize` rows. `total`
 * counts slots back to the start of the window while older readings exist, and
 * stops at this page when none do, so `hasNextPage` never promises a page of
 * nothing.
 *
 * Each slot returns the newest reading of every device in it, for the caller to
 * merge into the vehicle's picture at that time. The work is bounded and uses
 * the `(deviceId, recordedAt)` index: the devices on the page are found once,
 * then each slot's newest reading per device is a single-row lookup, a few at a
 * time.
 */
export async function readingsByInterval(
  where: Prisma.TelemetryReadingWhereInput,
  windowStart: Date,
  intervalSeconds: number,
  { page, pageSize }: { page: number; pageSize: number },
): Promise<{ slots: MergeableReading[][]; total: number }> {
  const intervalMs = intervalSeconds * 1000;
  const newest = await prisma.telemetryReading.findFirst({
    where,
    orderBy: { recordedAt: 'desc' },
    select: { recordedAt: true },
  });
  if (!newest) return { slots: [], total: 0 };

  const slotOf = (at: Date): number => Math.floor(at.getTime() / intervalMs);
  const startOf = (slot: number): Date => new Date(slot * intervalMs);
  const inSlots = (from: number, to: number): Prisma.TelemetryReadingWhereInput => ({
    recordedAt: { gte: startOf(from), lt: startOf(to + 1) },
  });

  const oldest = slotOf(windowStart);
  const latest = slotOf(newest.recordedAt);
  const span = latest - oldest + 1;
  const top = latest - (page - 1) * pageSize;
  const bottom = Math.max(oldest, top - pageSize + 1);
  // Past the start of the window: nothing here, and `total` already puts this
  // page beyond the last one.
  if (top < bottom) return { slots: [], total: span };

  const [devices, older] = await Promise.all([
    prisma.telemetryReading.groupBy({
      by: ['deviceId'],
      where: { AND: [where, inSlots(bottom, top)] },
    }),
    bottom > oldest
      ? prisma.telemetryReading.findFirst({
          where: { AND: [where, { recordedAt: { lt: startOf(bottom) } }] },
          orderBy: { recordedAt: 'desc' },
          select: { id: true },
        })
      : null,
  ]);
  const total = older ? span : (page - 1) * pageSize + (top - bottom + 1);

  const slots = Array.from({ length: top - bottom + 1 }, (_, index) => top - index);
  const lookups = slots.flatMap((slot) => devices.map(({ deviceId }) => ({ slot, deviceId })));
  const found = await inBatches(lookups, ({ slot, deviceId }) =>
    prisma.telemetryReading.findFirst({
      where: { AND: [where, { deviceId }, inSlots(slot, slot)] },
      orderBy: { recordedAt: 'desc' },
      select: { id: true },
    }),
  );

  const ids = found.flatMap((reading) => (reading ? [reading.id] : []));
  if (ids.length === 0) return { slots: [], total };

  const readings = await prisma.telemetryReading.findMany({
    where: { AND: [where, { id: { in: ids } }] },
    include: MERGEABLE_READING,
  });

  const bySlot = new Map<number, MergeableReading[]>();
  for (const reading of readings) {
    const slot = slotOf(reading.recordedAt);
    const group = bySlot.get(slot);
    if (group) group.push(reading);
    else bySlot.set(slot, [reading]);
  }

  // Newest slot first, as the unsampled history is ordered.
  return {
    slots: slots.flatMap((slot) => {
      const group = bySlot.get(slot);
      return group ? [group] : [];
    }),
    total,
  };
}
