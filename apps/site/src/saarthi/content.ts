import { FAMILY } from '../shared/family';
import type { Question, TitledText } from '../shared/product/product.types';

export const PRINCIPLES: TitledText[] = [
  {
    title: 'One product, one job',
    text: 'We do not put everything in one app. Each product is built for one kind of work and does it fully.',
  },
  {
    title: 'A website of its own',
    text: 'Every product has its own address, its own account and its own price, so nothing gets mixed up.',
  },
  {
    title: 'People do the checking',
    text: 'Important papers are read by software and then confirmed by a person before anyone is called verified.',
  },
];

export const STARTING_STEPS: TitledText[] = [
  {
    title: 'Read about a product',
    text: 'Scroll down. Each product has its own chapter, one at a time.',
  },
  {
    title: 'Open its website',
    text: 'Press Visit. You leave this page and land on that product’s own website.',
  },
  {
    title: 'Make your account there',
    text: 'Sign up or log in on the product’s website. That is where your work lives.',
  },
];

export const SAARTHI_QUESTIONS: Question[] = [
  {
    question: 'How do I open a product?',
    answer:
      'Press its Visit button on this page. It takes you to that product’s own website, where you create an account or log in.',
  },
  {
    question: 'Is it one account for everything?',
    answer:
      'No. Each product has its own website and its own account, so your vehicle records and your petrol pump records never sit together.',
  },
  {
    question: 'I already use Saarthi. What changes for me?',
    answer:
      'Only the name and the address. The product you use today becomes Vahak, with the same account and the same data.',
  },
  {
    question: 'Which one do I need?',
    answer: `If you own, drive or book a vehicle, open Vahak. If you own or work at a petrol pump, ${
      FAMILY.eendhan.live ? 'open Eendhan' : 'Eendhan is for you, and it is opening soon'
    }.`,
  },
  {
    question: 'What is VorldX Yatra?',
    answer:
      'Our software for tours and travels. It is being built now and will open on its own website.',
  },
];
