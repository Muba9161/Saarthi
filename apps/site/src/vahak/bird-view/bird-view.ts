import { each } from '../../shared/markup';

/** The 360 degree camera view, which is coming soon. `bird-view.client.ts` brings the picture. */

const BIRD_VIEWS = [
  { side: 'all', label: 'All round', text: 'The full circle in one picture, seen from above.' },
  { side: 'front', label: 'Front', text: 'The road ahead and whoever steps into it.' },
  { side: 'right', label: 'Right', text: 'The kerb, and how close you are to it.' },
  { side: 'back', label: 'Back', text: 'The auto standing behind you, before you reverse.' },
  { side: 'left', label: 'Left', text: 'The scooter you did not see.' },
];

/** The part of the bird view that one camera covers, turned to its side of the vehicle. */
const cameraFan = (side: string, degrees: number): string =>
  `<path class="camera-fan ${side}" transform="rotate(${degrees} 200 184)" d="M200 184L-60 -76H460Z"/>`;

export const BIRD_VIEW = `
  <div class="section bird-view" id="bird">
    <div class="wrap bird-view-layout">
      <div>
        <p class="coming-soon">Coming soon</p>
        <h3 class="reveal">Bird view</h3>
        <p class="lead reveal">A 360 degree camera view around the vehicle. You see it from above, with everything close to it on every side.</p>
        <p class="camera-count"><b>4</b> cameras as standard, or as many as you choose.</p>
        <div class="side-buttons" role="group" aria-label="Choose a side">${each(
          BIRD_VIEWS,
          ({ side, label, text }) =>
            `<button data-side="${side}" data-text="${text}" aria-pressed="${side === 'all'}">${label}</button>`,
        )}</div>
        <p id="bird-view-text" aria-live="polite">${BIRD_VIEWS[0]?.text ?? ''}</p>
      </div>
      <div>
        <svg id="bird-view-picture" class="all" viewBox="0 0 400 400" role="img" aria-label="A white car seen from straight above, a scooter on its left, a kerb on its right and an auto behind it">
          <defs><clipPath id="bird-view-circle"><circle cx="200" cy="200" r="196"/></clipPath></defs>
          <g clip-path="url(#bird-view-circle)">
            <image width="400" height="400"/>
            ${cameraFan('front', 0)}${cameraFan('right', 90)}${cameraFan('back', 180)}${cameraFan('left', 270)}
            <path class="camera-sweep" d="M200 184V-120A304 304 0 0 1 352 -79Z"/>
          </g>
          <circle class="view-ring" cx="200" cy="200" r="196"/>
        </svg>
        <p class="example-note is-centred">Example picture</p>
      </div>
    </div>
  </div>`;
