import type { Product, Question } from '../shared/product/product.types';
import { VAHAK_PRICES } from './vahak-prices';

/** Every word on VorldX Vahak, and the parts of it the main Saarthi page repeats. */
export const VAHAK: Product = {
  name: 'Vahak',
  host: 'vahak.vorldxsaarthi.com',
  tagline: 'Runs your vehicles',
  lead: 'Vahak is for anyone who owns, drives or books a vehicle. It keeps the vehicle, the driver, the trip and the papers in one record, for every kind: bike, scooter, auto, car, taxi, van, bus or truck, one or a hundred.',
  previousName:
    'Already use Saarthi? This is the same product with its own name. Your account and vehicles stay as they are.',
  imageAlt:
    'A scooter, a motorcycle, an auto, a car, a taxi, a van, a bus and a truck standing side by side',
  closing: 'Ready to run your vehicles on Vahak?',
  features: {
    title: 'What Vahak does',
    intro:
      'For every vehicle on Indian roads, from a scooter to a sleeper bus to a multi-axle truck.',
    items: [
      {
        title: 'Live map',
        text: 'See every vehicle where it actually is, with its arrival time. Leaving the route or running late raises an alert by itself.',
      },
      {
        title: 'Live telemetry',
        text: 'Speed, fuel level, engine load, coolant, battery and odometer, read from the vehicle while it moves.',
      },
      {
        title: 'Bird view',
        text: 'Coming soon. A 360 degree camera view around the vehicle, seen from above, with four cameras or as many as you choose.',
      },
      {
        title: 'Ride along',
        text: 'Travelling in someone else’s vehicle? Type its number, choose your family and they follow you live until you stop.',
      },
      {
        title: 'Loads and quotes',
        text: 'Customers post what needs moving. Verified fleets quote with a real vehicle and driver, so price, time and score sit side by side.',
      },
      {
        title: 'Trips',
        text: 'Accept a quote and the trip is made, the vehicle assigned and the driver told. Nobody types it twice.',
      },
      {
        title: 'Documents',
        text: 'RC, insurance, permit, fitness and PUC in one place, with warnings 30, 15 and 7 days before anything runs out.',
      },
      {
        title: 'SOS',
        text: 'One tap calls for help nearby, in widening circles, until somebody answers. It works on every plan.',
      },
      {
        title: 'Driver score',
        text: 'Every point gained or lost shows its reason and the record it came from, so a driver can question it.',
      },
      {
        title: 'Running costs',
        text: 'Fuel, toll, EMI and expenses, kept against the vehicle and the trip that caused them.',
      },
      {
        title: 'Return loads',
        text: 'Find work for the way back, so the vehicle does not come home empty.',
      },
      { title: 'Maintenance', text: 'Service and repairs noted on the vehicle they belong to.' },
      {
        title: 'Help nearby',
        text: 'Fuel, workshops, tyres, food and parking, sorted by road distance.',
      },
      {
        title: 'Saarthi Mitra',
        text: 'Ask a question in plain words. It answers only from records you are allowed to open, and shows which ones.',
      },
      {
        title: 'Analytics',
        text: 'Use, cost and driver performance, read straight from the trips. No monthly spreadsheet.',
      },
    ],
  },
  audiences: {
    title: 'Who uses Vahak',
    items: [
      {
        title: 'Vehicle owner',
        text: 'Your own bike, scooter, auto, car or van. Its papers, costs and place on the map stay in your pocket, and you can share it with the people who use it.',
        points: ['Paper warnings', 'Share with family', 'SOS on every plan'],
      },
      {
        title: 'Fleet owner',
        text: 'Vehicles, drivers, documents, orders, trips, fuel, EMI and toll on one screen, with reports that come from the same records.',
        points: ['Live map of the fleet', 'Expiry warnings', 'Bids and return loads'],
      },
      {
        title: 'Driver',
        text: 'The current trip, one-tap SOS, fuel and workshops nearby, a score that explains itself, and a career profile that stays with the driver between employers.',
        points: ['Humsafar phone app', 'Papers without signal', 'Own career profile'],
      },
      {
        title: 'Customer',
        text: 'Post what needs moving, compare quotes from verified fleets, follow the real vehicle to your gate and rate what arrived.',
        points: ['Free to join', 'Quotes side by side', 'Live delivery map'],
      },
      {
        title: 'Seller',
        text: 'List what you sell once, in any category. Fleet owners find it and buy from you for their customers, and you follow the dispatch out of your gate.',
        points: ['Product catalogue', 'Stock and availability', 'Pickup tracking'],
      },
      {
        title: 'Travel operator',
        text: 'Publish passenger packages, take bookings and run the taxis and buses behind them with the same vehicle and document tools.',
        points: ['Packages', 'Bookings', 'Vehicles and drivers'],
      },
      {
        title: 'Truck association',
        text: 'A desk that receives the SOS alerts raised in your district, with the services and responders needed to close them.',
        points: ['District emergency desk', 'Nearby services', 'Shared alerts'],
      },
    ],
  },
  steps: {
    title: 'From your number plate to the live map',
    items: [
      {
        title: 'Add your vehicle',
        text: 'Pick its kind, from scooter to truck, and enter its number.',
      },
      {
        title: 'Put its papers in',
        text: 'Take a photo of each paper. The number and dates are read for you, and you can correct them.',
      },
      {
        title: 'Connect it',
        text: 'Use the driver’s phone, an OBD plug or a 4G tracker. You choose how much you want to see.',
      },
      {
        title: 'Watch it live',
        text: 'Position, arrival time, readings and alerts, on the website and on your phone.',
      },
    ],
  },
  equipment: {
    title: 'What goes in the vehicle',
    items: [
      {
        title: 'Humsafar driver app',
        price: 'Included',
        image: 'phone',
        text: 'The driver’s phone app: trip, ten safety checks before leaving, papers that open without signal, fuel slips from a photo, and SOS. Android 8 and later.',
      },
      {
        title: 'OBD plug',
        price: `${VAHAK_PRICES.obdPlug} once`,
        image: 'obd',
        text: 'Plugs into the vehicle’s OBD port. Reads ignition, odometer, engine hours and fault codes, and reports through the driver app.',
      },
      {
        title: '4G tracker',
        price: `${VAHAK_PRICES.tracker4g} once`,
        image: 'tracker',
        text: 'Has its own connection, so the vehicle stays on the map even when the phone is off. Notes ignition, harsh braking and over-speeding.',
      },
    ],
  },
  pricing: {
    title: 'What Vahak costs',
    note: `Prices include GST and your first vehicle where the plan has one. Each extra vehicle is ${VAHAK_PRICES.extraVehicle} a month. Trackers are paid once, with no monthly fee.`,
    items: [
      {
        name: 'Free',
        price: VAHAK_PRICES.free,
        per: 'a month',
        summary: 'You are not running a vehicle',
        points: [
          'Post a need and compare offers',
          'Follow your order on the map',
          'No card and no tracker',
        ],
      },
      {
        name: 'Personal',
        price: VAHAK_PRICES.personal,
        per: 'a month',
        summary: 'Your own bike, scooter, auto, car or van',
        points: [
          'Drive it yourself or hand it to a driver',
          'Document warnings and SOS',
          'A tracker is optional',
        ],
      },
      {
        name: 'Business',
        price: VAHAK_PRICES.business,
        per: 'a month',
        summary: 'Fleets, taxis, tours and travel',
        points: [
          'Trips, dispatch and the driver app',
          'Your whole team included',
          'Tracker for live telemetry',
        ],
      },
      {
        name: 'Seller',
        price: VAHAK_PRICES.seller,
        per: 'a month',
        summary: 'You sell goods or materials',
        points: ['Catalogue with stock', 'Fleet owners find and buy from you', 'No vehicle needed'],
      },
    ],
  },
};

export const VAHAK_QUESTIONS: Question[] = [
  {
    question: 'I already use Saarthi. What changes for me?',
    answer:
      'Only the name and the address. The product you use today is now called Vahak, with the same account and the same data.',
  },
  {
    question: 'Do I need a tracker?',
    answer:
      'No. The driver’s phone can show where the vehicle is. A 4G tracker is for when you want the vehicle on the map even if the phone is off. You pay for it once.',
  },
  {
    question: 'Does a driver have to pay?',
    answer:
      'No. A driver who works for a fleet is covered by the fleet, so there is nothing to pay.',
  },
  {
    question: 'Which vehicles can I add?',
    answer:
      'Scooters, motorcycles, autos and e-rickshaws, cars, taxis, vans, buses and trucks. Taxis, buses and trucks go on the Business plan.',
  },
  {
    question: 'How many cameras does bird view need?',
    answer:
      'Four is the standard set, and you can choose a different number. Bird view is coming soon.',
  },
  {
    question: 'Is SOS only on the paid plans?',
    answer: 'No, SOS works on every plan. In a life-threatening emergency always call 112 first.',
  },
  {
    question: 'Can I use it for one bike?',
    answer: 'Yes. The Personal plan is made for your own bike, scooter, auto, car or van.',
  },
];
