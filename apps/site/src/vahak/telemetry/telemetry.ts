import { each, image } from '../../shared/markup';

/** Example readings of one vehicle. `telemetry.client.ts` keeps them moving. */

const READINGS = [
  { label: 'Speed', unit: 'km/h', value: 46, min: 0, max: 100, jitter: 5 },
  { label: 'Fuel level', unit: '%', value: 62, min: 0, max: 100, jitter: 0 },
  { label: 'Engine speed', unit: 'rpm', value: 2150, min: 0, max: 6000, jitter: 160 },
  { label: 'Engine load', unit: '%', value: 41, min: 0, max: 100, jitter: 6 },
  { label: 'Coolant', unit: '°C', value: 88, min: 0, max: 130, jitter: 1 },
  { label: 'Battery', unit: 'V', value: 13.8, min: 0, max: 16, jitter: 0.1 },
];

export const TELEMETRY = `
  <div class="section telemetry" id="live">
    <div class="wrap">
      <div class="section-head">
        <h3 class="reveal">Live telemetry</h3>
        <p class="reveal">The vehicle tells you how it is, not only where it is. Readings come through the OBD plug or a tracker, for vehicles that report them.</p>
      </div>
      <figure class="dashboard-photo">
        ${image('vahak/dashboard-lights', { alt: 'The dashboard of a car at night, its dials lit in orange', width: 1800, height: 1035, small: { width: 900, shown: { phone: 100, wide: 86 } } })}
        <figcaption>Example readings</figcaption>
      </figure>
      <ul class="reading-grid">${each(READINGS, ({ label, unit, value, min, max, jitter }) => {
        const share = ((value - min) / (max - min)).toFixed(3);
        return `<li data-value="${value}" data-min="${min}" data-max="${max}" data-jitter="${jitter}"><span>${label}</span><b><i>${value.toLocaleString('en-IN')}</i> ${unit}</b><em style="--share:${share}"></em></li>`;
      })}</ul>
    </div>
  </div>`;
