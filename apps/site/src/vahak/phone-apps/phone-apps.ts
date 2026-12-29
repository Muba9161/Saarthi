import { each, image } from '../../shared/markup';

/** The owner app and Humsafar, side by side, with real screens of Humsafar. */

const APPS = [
  {
    id: 'owner',
    audience: 'For the owner',
    name: 'Vahak owner app',
    tagline: 'The whole garage in your hand.',
    features: [
      { title: 'Live map', text: 'Every vehicle with its covered trail and readings' },
      { title: 'Trips', text: 'Create a trip, choose a driver, watch it finish' },
      { title: 'Papers', text: 'Photograph a paper and its number and dates are filled in' },
      { title: 'Running costs', text: 'Fuel, service, slips, loans, FASTag and toll' },
      { title: 'Sharing', text: 'Let family or staff follow a vehicle' },
      { title: 'Camera', text: 'Open the live camera of a vehicle that has one' },
      { title: 'Drive mode', text: 'Big buttons for owners who drive themselves' },
    ],
  },
  {
    id: 'humsafar',
    audience: 'For the person in the vehicle',
    name: 'Humsafar',
    tagline: 'The companion on the road.',
    features: [
      { title: 'Scan and go', text: 'Scan the code on the vehicle and the owner approves' },
      { title: 'Ten checks', text: 'Tyres, lights and brakes, one card at a time' },
      { title: 'Papers offline', text: 'RC, insurance, permit and licence without signal' },
      { title: 'Ride along', text: 'Family follow you live, whichever vehicle you sit in' },
      { title: 'Hey Saarthi', text: 'Ask by voice and keep your eyes on the road' },
      { title: 'Fuel slips', text: 'A photo of the slip becomes the entry' },
      { title: 'SOS', text: 'One tap from help on every screen of the trip' },
    ],
  },
];

const HUMSAFAR_SCREENS = [
  {
    image: 'humsafar-approval',
    caption: 'Approval',
    imageAlt: 'Humsafar waiting for the owner to approve the vehicle',
  },
  {
    image: 'humsafar-check',
    caption: 'Safety check',
    imageAlt: 'Humsafar pre-trip safety check, lights',
  },
  {
    image: 'humsafar-road',
    caption: 'On the road',
    imageAlt: 'Humsafar home screen reporting live',
  },
  { image: 'humsafar-papers', caption: 'Papers', imageAlt: 'Humsafar papers kept on the phone' },
];

export const PHONE_APPS = `
  <div class="section phone-apps" id="apps">
    <div class="wrap">
      <div class="section-head">
        <h3 class="reveal">Two apps, one vehicle</h3>
        <p class="reveal">The owner has one app and the person in the vehicle has the other. Both open the same record.</p>
      </div>
      <div class="app-cards">${each(
        APPS,
        ({ id, audience, name, tagline, features }) =>
          `<section class="app-${id} reveal"><small>${audience}</small><h4>${name}</h4><p>${tagline}</p><ul>${each(features, ({ title, text }) => `<li><b>${title}</b><span>${text}</span></li>`)}</ul></section>`,
      )}</div>
      <p class="example-note">Real screens from Humsafar</p>
      <ul class="app-screens" tabindex="0" aria-label="Humsafar screens">${each(
        HUMSAFAR_SCREENS,
        ({ image: picture, caption, imageAlt }) =>
          `<li>${image(`vahak/${picture}`, { alt: imageAlt, width: 480, height: 1100 })}<span>${caption}</span></li>`,
      )}</ul>
    </div>
  </div>`;
