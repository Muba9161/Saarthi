import { each, image } from '../../shared/markup';

/** VorldX Vahak: the one phone app, its download, and real screens of the driver's side. */

const DOWNLOAD_ICON =
  '<svg class="download-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3v10M5.5 8.5 10 13l4.5-4.5M4 17h12"/></svg>';

const APP = {
  id: 'vahak',
  audience: 'For the owner and the driver',
  name: 'VorldX Vahak',
  tagline: 'One app for the whole vehicle.',
  release: '/api/v1/driver-app/public',
  requires: 'Android 8 and later. Owners and drivers sign in to the same app.',
  features: [
    { title: 'Live map', text: 'Every vehicle with its covered trail and readings' },
    { title: 'Trips', text: 'Create a trip, choose a driver, watch it finish' },
    { title: 'Scan and drive', text: 'Scan the vehicle, pass the safety check, and drive' },
    { title: 'Papers', text: 'Photograph a paper and its number and dates are filled in' },
    { title: 'Running costs', text: 'Fuel, service, slips, loans, FASTag and toll' },
    { title: 'Ride along', text: 'Family follow the trip live, whoever is in the vehicle' },
    { title: 'Hey Saarthi', text: 'Ask by voice and keep your eyes on the road' },
  ],
};

const VAHAK_SCREENS = [
  {
    image: 'humsafar-approval',
    caption: 'Approval',
    imageAlt: 'Vahak waiting for the owner to approve the vehicle',
  },
  {
    image: 'humsafar-check',
    caption: 'Safety check',
    imageAlt: 'Vahak pre-trip safety check, lights',
  },
  {
    image: 'humsafar-road',
    caption: 'On the road',
    imageAlt: 'Vahak home screen reporting live',
  },
  { image: 'humsafar-papers', caption: 'Papers', imageAlt: 'Vahak papers kept on the phone' },
];

export const PHONE_APPS = `
  <div class="section phone-apps" id="apps">
    <div class="wrap">
      <div class="section-head">
        <h3 class="reveal">One app, one vehicle</h3>
        <p class="reveal">The owner and the person in the vehicle open the same app. Sign in and it opens to your own screens.</p>
      </div>
      <div class="app-cards app-cards-one">
        <section class="app-${APP.id} reveal"><small>${APP.audience}</small><h4>${APP.name}</h4><p>${APP.tagline}</p><ul>${each(APP.features, ({ title, text }) => `<li><b>${title}</b><span>${text}</span></li>`)}</ul><div class="app-download" data-release="${APP.release}"><a class="btn" href="${APP.release}/download" download>${DOWNLOAD_ICON} Download ${APP.name}</a><p><span data-build></span>${APP.requires}</p></div></section>
      </div>
      <p class="example-note">Tap Download on your Android phone. The app comes straight from us and not from the Play Store, so your phone will ask you to allow it once.</p>
      <p class="example-note">Real screens from the app</p>
      <ul class="app-screens" tabindex="0" aria-label="Vahak screens">${each(
        VAHAK_SCREENS,
        ({ image: picture, caption, imageAlt }) =>
          `<li>${image(`vahak/${picture}`, { alt: imageAlt, width: 480, height: 1100 })}<span>${caption}</span></li>`,
      )}</ul>
    </div>
  </div>`;
