import mapPicture from '../../images/vahak/map.webp';
import { find, loadPictureWhenNear, prefersCalm, watchVisibility } from '../../shared/dom';

const STATUS = [
  'Left Nagpur',
  'Running on time',
  'Stopped for fuel',
  'Back on the road',
  'Reached Pune',
] as const;
const DRIVE_TIME = 19_500;
/** The drive and the short rest in Pune before it starts again. */
const ROUND_TIME = 22_000;
const WIDE_VIEW = '200 270 790 410';
const PHONE_WIDTH = 760;

/** Drives the example trip along the road, while the map is on the screen. */
export function startExampleTrip(): void {
  const map = find<SVGSVGElement>('#trip-map');
  const covered = find<SVGPathElement>('#trip-covered');
  const marker = find<SVGGElement>('#trip-marker');
  const status = find('#trip-status');
  if (!map || !covered || !marker || !status) return;

  loadPictureWhenNear(map, mapPicture);

  const length = covered.getTotalLength();
  /** Puts the vehicle at a share of the road, from 0 in Nagpur to 1 in Pune. */
  const moveTo = (share: number): void => {
    const { x, y } = covered.getPointAtLength(length * share);
    marker.setAttribute('transform', `translate(${x} ${y})`);
    covered.setAttribute('stroke-dasharray', `${length * share} ${length}`);
    // A phone follows the vehicle closely, a wide screen shows the whole road.
    const left = Math.max(0, Math.min(580, x - 215));
    const isPhone = window.innerWidth < PHONE_WIDTH;
    map.setAttribute('viewBox', isPhone ? `${left} ${y - 185} 430 370` : WIDE_VIEW);
    const label = STATUS[share >= 1 ? 4 : Math.min(3, Math.floor(share * 4))];
    if (label && status.textContent !== label) status.textContent = label;
  };

  moveTo(0.4);
  if (prefersCalm()) return;

  let visible = false;
  let startedAt = 0;
  const drive = (now: number): void => {
    if (!visible) return;
    startedAt ||= now;
    moveTo(Math.min(1, ((now - startedAt) % ROUND_TIME) / DRIVE_TIME));
    requestAnimationFrame(drive);
  };
  watchVisibility(map, (isVisible) => {
    const starts = isVisible && !visible;
    visible = isVisible;
    if (starts) requestAnimationFrame(drive);
  });
}
