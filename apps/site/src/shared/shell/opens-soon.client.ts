import { FAMILY, type SiteId } from '../family';
import { closest, find } from '../dom';

const isSiteId = (id: string | undefined): id is SiteId => id !== undefined && id in FAMILY;

/** Shows the "opens soon" message for a website of the family that is not live yet. */
export function startOpensSoon(): void {
  const message = find('#opens-soon');
  const name = find('#opens-soon-name');
  const back = find('[data-back]');
  if (!message || !name || !back) return;

  let openedFrom: HTMLElement | null = null;
  const close = (): void => {
    message.hidden = true;
    openedFrom?.focus();
  };
  back.addEventListener('click', close);
  window.addEventListener('keydown', ({ key }) => {
    if (key === 'Escape' && !message.hidden) close();
  });

  document.addEventListener('click', (event) => {
    const link = closest(event, '[data-soon]');
    const id = link?.dataset.soon;
    if (!link || !isSiteId(id)) return;
    event.preventDefault();
    openedFrom = link;
    link.closest('dialog')?.close();
    name.textContent = `VorldX ${FAMILY[id].name}`;
    message.dataset.product = id;
    message.hidden = false;
    back.focus();
  });
}
