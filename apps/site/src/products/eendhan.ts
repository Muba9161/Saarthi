import type { Product } from '../shared/product/product.types';

/** VorldX Eendhan as the main Saarthi page introduces it; its own website lives in VX-Petrol_Partner. */
export const EENDHAN: Product = {
  name: 'Eendhan',
  host: 'eendhan.vorldxsaarthi.com',
  tagline: 'Runs your petrol pump',
  lead: 'Eendhan is for petrol pump owners and the people who work there. It takes an outlet from its first document to its evening shift, and keeps fuel status honest for the public.',
  previousName: null,
  imageAlt: 'A fuel dispenser with a round dial and two nozzles',
  closing: 'Ready to bring your outlet online?',
  features: {
    title: 'What Eendhan does',
    intro: 'The paperwork, the people and the pump, one outlet at a time or many together.',
    items: [
      {
        title: 'Document checklist',
        text: 'A list made for your business type, your oil company and your licences. You see only the papers you need.',
      },
      {
        title: 'Verification',
        text: 'Software reads each file, registries confirm the details and a reviewer signs off. Oil company, PESO and Legal Metrology papers are never passed by software alone.',
      },
      {
        title: 'Fuel status',
        text: 'Mark petrol and diesel as available, limited or unavailable. Every update carries its time, and after an hour it is shown as unconfirmed.',
      },
      {
        title: 'Team and roles',
        text: 'Invite staff by role. Each person sees only the outlet and the work that is theirs.',
      },
      {
        title: 'Shifts and leave',
        text: 'Plan shifts, mark attendance and approve leave in one place.',
      },
      { title: 'Daily checklists', text: 'Attendants finish the day’s checks on their own phone.' },
      {
        title: 'Machines',
        text: 'An equipment list for every outlet, with maintenance tickets from report to repair.',
      },
      {
        title: 'Many outlets',
        text: 'Each outlet keeps its own address, team, papers and status under one owner account.',
      },
      {
        title: 'Public listing',
        text: 'Once verified and switched on, drivers can find your outlet on the map with its location, fuel types, hours and timed status.',
      },
    ],
  },
  audiences: {
    title: 'Who uses Eendhan',
    items: [
      {
        title: 'Owner',
        text: 'Everything about every outlet: business details, documents, billing, team and the public listing.',
        points: ['All outlets', 'Billing', 'Documents'],
      },
      {
        title: 'General manager',
        text: 'Runs the outlets day to day with the owner’s view, except changing the billing or the business itself.',
        points: ['Team and invites', 'Shifts', 'Fuel status'],
      },
      {
        title: 'Outlet manager',
        text: 'Looks after the outlets given to them: people, shifts, machines and fuel status.',
        points: ['Own outlets only', 'Leave approvals', 'Maintenance tickets'],
      },
      {
        title: 'Attendant',
        text: 'A simple phone screen for attendance, the daily checklist and the shift.',
        points: ['Attendance', 'Checklist', 'Phone friendly'],
      },
    ],
  },
  steps: {
    title: 'From registration to live in three steps',
    items: [
      {
        title: 'Register and add outlets',
        text: 'Create the owner account, add your business and each outlet with its address.',
      },
      {
        title: 'Upload and get verified',
        text: 'Follow your checklist and track every document from upload to approval.',
      },
      {
        title: 'Run it and go live',
        text: 'Invite staff, keep fuel status current and switch on the public listing.',
      },
    ],
  },
  equipment: {
    title: 'What the public sees',
    items: [
      {
        title: 'Shared',
        price: 'Public',
        image: null,
        text: 'Location, fuel types, opening hours and fuel status with its time.',
      },
      {
        title: 'Never shared',
        price: 'Private',
        image: null,
        text: 'Documents, staff records, PAN and KYC. They stay inside your account.',
      },
      {
        title: 'Always your choice',
        price: 'Owner',
        image: null,
        text: 'The listing goes live only after verification, with an active plan, when the owner switches it on.',
      },
    ],
  },
  pricing: {
    title: 'What Eendhan costs',
    note: 'GST is always shown before you pay.',
    items: [
      {
        name: 'Every outlet',
        price: '₹1,499',
        per: 'per outlet a month, plus GST',
        summary: 'One price, the same for each outlet',
        points: [
          'All staff roles',
          'Verification and documents',
          'Shifts, checklists and machines',
          'Public listing',
        ],
      },
      {
        name: 'First 100 owners',
        price: '50% off',
        per: 'your first outlet, for 12 months',
        summary: 'The founding offer',
        points: ['For the first 100 eligible owner accounts', 'One founding place per owner'],
      },
    ],
  },
};
