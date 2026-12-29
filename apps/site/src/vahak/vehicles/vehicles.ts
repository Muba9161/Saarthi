import { each, image } from '../../shared/markup';

/** Every kind of vehicle Vahak is for, each with its photo. */

const VEHICLE_KINDS = [
  {
    image: 'kind-scooter',
    name: 'Scooter',
    examples: 'Petrol and electric',
    imageAlt: 'A grey scooter parked outside a house',
  },
  {
    image: 'kind-motorcycle',
    name: 'Motorcycle',
    examples: 'Commuter, cruiser, sports',
    imageAlt: 'A black motorcycle beside a tea stall',
  },
  {
    image: 'kind-auto',
    name: 'Auto',
    examples: 'Passenger, e-rickshaw, cargo',
    imageAlt: 'A yellow and green auto on a wet road',
  },
  {
    image: 'kind-car',
    name: 'Car',
    examples: 'Hatchback, sedan, SUV',
    imageAlt: 'A white car parked at home',
  },
  {
    image: 'kind-taxi',
    name: 'Taxi',
    examples: 'Cabs for local and outstation',
    imageAlt: 'A white taxi outside a railway station',
  },
  {
    image: 'kind-van',
    name: 'Van',
    examples: 'Passenger, cargo, tempo traveller',
    imageAlt: 'A white van on a hill road',
  },
  {
    image: 'kind-bus',
    name: 'Bus',
    examples: 'City, coach, sleeper, school',
    imageAlt: 'An orange and white bus at a bus stand',
  },
  {
    image: 'kind-truck',
    name: 'Truck',
    examples: 'Mini, open, container, tanker, trailer',
    imageAlt: 'An orange container truck in a yard',
  },
];

export const VEHICLES = `
  <div class="section vehicle-kinds" id="kinds">
    <div class="wrap">
      <div class="section-head">
        <h3 class="reveal">Every vehicle, not one kind</h3>
        <p class="reveal">Whatever you own or drive, it gets the same record: where it is, what it costs and which papers are due.</p>
      </div>
      <ul class="kind-grid">${each(
        VEHICLE_KINDS,
        ({ image: picture, name, examples, imageAlt }) =>
          `<li class="reveal">${image(`vahak/${picture}`, { alt: imageAlt, width: 760, height: 507, small: { width: 420, shown: { phone: 50, wide: 25 } } })}<div><h4>${name}</h4><p>${examples}</p></div></li>`,
      )}</ul>
    </div>
  </div>`;
