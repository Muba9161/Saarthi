import { closest, find } from '../shared/dom';

/** "Open a product": the window that asks which website to open. */
export function startProductChooser(): void {
  const chooser = find<HTMLDialogElement>('#product-chooser');
  if (!chooser) return;
  document.addEventListener('click', (event) => {
    if (closest(event, '[data-choose-product]')) chooser.showModal();
    else if (event.target === chooser || closest(event, '[data-close]')) chooser.close();
  });
}
