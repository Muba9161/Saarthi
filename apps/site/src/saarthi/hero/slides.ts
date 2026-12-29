/** One view of the hero. `size` is the width of the title, in hundredths of the frame. */
export interface HeroSlide {
  kicker: string;
  title: string;
  size: number;
  text: string;
  facts: ReadonlyArray<readonly [value: string, note: string]>;
}

export const FIRST_SLIDE: HeroSlide = {
  kicker: 'Vehicles and the',
  title: 'ROADSIDE',
  size: 6.1,
  text: 'VorldX Saarthi is the department of VorldX for vehicle and roadside services.',
  facts: [
    ['Department', 'of VorldX'],
    ['Vehicle', 'services'],
    ['Roadside', 'services'],
  ],
};

export const HERO_SLIDES: readonly HeroSlide[] = [
  FIRST_SLIDE,
  {
    kicker: 'One product',
    title: 'ONE JOB',
    size: 7.4,
    text: 'We do not put everything in one app. Each product does one kind of work, fully.',
    facts: [
      ['Its own', 'website'],
      ['Its own', 'account'],
      ['Its own', 'price'],
    ],
  },
  {
    kicker: 'Checked by',
    title: 'PEOPLE',
    size: 7.8,
    text: 'Software reads important papers. A person confirms them before anyone is called verified.',
    facts: [
      ['Read', 'by software'],
      ['Confirmed', 'by a person'],
      ['Private', 'by default'],
    ],
  },
];
