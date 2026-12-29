export interface TitledText {
  title: string;
  text: string;
}

export interface Question {
  question: string;
  answer: string;
}

export interface Audience extends TitledText {
  points: string[];
}

export interface EquipmentItem extends TitledText {
  price: string;
  /** Image file name without its extension, or null when the item has no picture. */
  image: string | null;
}

export interface PriceCard {
  name: string;
  price: string;
  per: string;
  summary: string;
  points: string[];
}

export interface Product {
  name: string;
  host: string;
  tagline: string;
  lead: string;
  /** Tells people who knew the product under an earlier name that nothing else changed. */
  previousName: string | null;
  imageAlt: string;
  closing: string;
  features: { title: string; intro: string; items: TitledText[] };
  audiences: { title: string; items: Audience[] };
  steps: { title: string; items: TitledText[] };
  equipment: { title: string; items: EquipmentItem[] };
  pricing: { title: string; note: string; items: PriceCard[] };
}
