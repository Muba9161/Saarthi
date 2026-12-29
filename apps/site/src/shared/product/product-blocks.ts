import type { Product, Question } from './product.types';
import { HEXAGON, each, list } from '../markup';

/**
 * The parts of a product's story: what it does, who uses it, how it starts,
 * what it needs and what it costs. The product's own website shows them all;
 * the main Saarthi page shows some of them inside the product's chapter, where
 * `anchorPrefix` keeps the ids of two chapters apart.
 */

export function features(
  { features: block, previousName }: Product,
  { anchorPrefix = '', hexagons = false } = {},
): string {
  const before =
    previousName && !anchorPrefix ? `<p class="previous-name">${previousName}</p>` : '';
  return `
  <div class="section part-features" id="${anchorPrefix}does">
    <div class="wrap">
      ${before}
      <div class="section-head"><h3 class="reveal">${block.title}</h3><p class="reveal">${block.intro}</p></div>
      <ul class="feature-list">${each(
        block.items,
        ({ title, text }) =>
          `<li class="reveal">${hexagons ? HEXAGON : ''}<h4>${title}</h4><p>${text}</p></li>`,
      )}</ul>
    </div>
  </div>`;
}

export function audiences(product: Product, { anchorPrefix = '' } = {}): string {
  const { title, items } = product.audiences;
  const id = product.name.toLowerCase();
  const tabs = each(items, (item, index) => {
    const selected = index === 0;
    return `<button role="tab" id="${id}t${index}" aria-controls="${id}p${index}" aria-selected="${selected}" tabindex="${selected ? 0 : -1}">${item.title}</button>`;
  });
  const panels = each(
    items,
    (item, index) =>
      `<div role="tabpanel" id="${id}p${index}" aria-labelledby="${id}t${index}"${index === 0 ? '' : ' hidden'}><h4>${item.title}</h4><p>${item.text}</p><ul>${list(item.points)}</ul></div>`,
  );
  return `
  <div class="section part-audiences" id="${anchorPrefix}who">
    <div class="wrap audiences">
      <div><h3 class="reveal">${title}</h3><div class="audience-tabs" role="tablist" aria-label="${title}">${tabs}</div></div>
      <div class="audience-panels">${panels}</div>
    </div>
  </div>`;
}

export function steps({ steps: block }: Product, illustration: string): string {
  return `
  <div class="section part-steps" id="how">
    <div class="wrap">
      <h3 class="reveal">${block.title}</h3>
      ${illustration}
      <ol class="step-list" style="--columns:${block.items.length}">${each(
        block.items,
        ({ title, text }, index) =>
          `<li class="reveal"><b>${index + 1}</b><h4>${title}</h4><p>${text}</p></li>`,
      )}</ol>
    </div>
  </div>`;
}

export function equipment(
  { equipment: block }: Product,
  pictures: Readonly<Record<string, string>>,
): string {
  return `
  <div class="section part-kit" id="kit">
    <div class="wrap">
      <h3 class="reveal">${block.title}</h3>
      <ul class="kit-list">${each(
        block.items,
        ({ title, price, image, text }) =>
          `<li class="reveal">${image ? (pictures[image] ?? '') : ''}<div><h4>${title}</h4><em>${price}</em></div><p>${text}</p></li>`,
      )}</ul>
    </div>
  </div>`;
}

export function pricing({ pricing: block }: Product, { anchorPrefix = '' } = {}): string {
  return `
  <div class="section part-pricing" id="${anchorPrefix}cost">
    <div class="wrap">
      <h3 class="reveal">${block.title}</h3>
      <ul class="price-list${block.items.length === 2 ? ' has-two' : ''}">${each(
        block.items,
        ({ name, price, per, summary, points }) =>
          `<li class="reveal"><h4>${name}</h4><b>${price}</b><small>${per}</small><p>${summary}</p><ul>${list(points)}</ul></li>`,
      )}</ul>
      <p class="price-note">${block.note}</p>
    </div>
  </div>`;
}

export const closing = (product: Product, actions: string): string => `
  <div class="section part-closing">
    <div class="wrap closing"><h3 class="reveal">${product.closing}</h3><div class="actions">${actions}</div></div>
  </div>`;

export const questions = (items: Question[]): string => `
  <section class="page-part" id="faq">
    <div class="section">
      <div class="wrap faq">
        <h3 class="reveal">Good questions</h3>
        <div>${each(
          items,
          ({ question, answer }, index) =>
            `<details${index === 0 ? ' open' : ''}><summary>${question}<i aria-hidden="true"></i></summary><p>${answer}</p></details>`,
        )}</div>
      </div>
    </div>
  </section>`;
