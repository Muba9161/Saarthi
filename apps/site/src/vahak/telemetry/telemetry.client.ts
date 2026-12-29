import { find, findAll, prefersCalm, watchVisibility } from '../../shared/dom';

const REFRESH_TIME = 1600;

/** Moves the example readings a little, while they are on the screen. */
export function startTelemetry(): void {
  const grid = find('.reading-grid');
  if (!grid || prefersCalm()) return;

  let visible = false;
  watchVisibility(grid, (isVisible) => {
    visible = isVisible;
  });
  const readings = findAll('li', grid);
  window.setInterval(() => {
    if (visible && !document.hidden) readings.forEach(refresh);
  }, REFRESH_TIME);
}

function refresh(reading: HTMLElement): void {
  const { value, min, max, jitter } = reading.dataset;
  const spread = Number(jitter);
  const next = Number(value) + (Math.random() * 2 - 1) * spread;
  const number = find('i', reading);
  if (number) {
    const isFine = spread > 0 && spread < 1;
    number.textContent = isFine ? next.toFixed(1) : Math.round(next).toLocaleString('en-IN');
  }
  const share = (next - Number(min)) / (Number(max) - Number(min));
  find('em', reading)?.style.setProperty('--share', String(share));
}
