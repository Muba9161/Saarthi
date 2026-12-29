import { each, image } from '../../shared/markup';

/** Letting family follow a journey in any vehicle. */

const RIDE_ALONG_STEPS = [
  {
    title: 'Type the vehicle number',
    text: 'Any cab, bus, auto or friend’s car. Nobody has to approve it.',
  },
  { title: 'Choose who follows', text: 'Family by mobile number, or a live link on WhatsApp.' },
  {
    title: 'Travel',
    text: 'They see you move on the map until you stop sharing. It stops by itself after 12 hours.',
  },
];

export const RIDE_ALONG = `
  <div class="section ride-along" id="ride">
    <figure>${image('vahak/ride-along', { alt: 'A passenger in the back seat of a cab at night looking at her phone', width: 1000, height: 1250, small: { width: 800, shown: { phone: 100, wide: 45 } } })}</figure>
    <div class="wrap">
      <div class="section-head">
        <h3 class="reveal">Ride along</h3>
        <p class="reveal">You are not driving, you are only sitting in it. Your family can still see that you are on the way. It is inside Humsafar.</p>
      </div>
      <ol class="ride-steps">${each(
        RIDE_ALONG_STEPS,
        ({ title, text }, index) =>
          `<li class="reveal"><b>${index + 1}</b><h4>${title}</h4><p>${text}</p></li>`,
      )}</ol>
    </div>
  </div>`;
