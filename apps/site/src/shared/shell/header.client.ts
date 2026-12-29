import { closest, find, findAll } from '../dom';

/** The phone menu, and the line under the menu link of the chapter on screen. */
export function startHeader(): void {
  const header = find('.site-header');
  const button = find('.menu-button');
  if (!header || !button) return;

  const setOpen = (open: boolean): void => {
    header.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', () => setOpen(!header.classList.contains('is-open')));
  header.addEventListener('click', (event) => {
    if (closest(event, 'nav a, nav button')) setOpen(false);
  });
  window.addEventListener('keydown', ({ key }) => {
    if (key === 'Escape') setOpen(false);
  });

  followReader(findAll<HTMLAnchorElement>('.site-header nav > a'));
}

function followReader(links: HTMLAnchorElement[]): void {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        links
          .find(({ hash }) => hash === `#${target.id}`)
          ?.classList.toggle('is-active', isIntersecting);
      }
    },
    { rootMargin: '-40% 0px -55%' },
  );
  for (const { hash } of links) {
    const chapter = hash.length > 1 ? find(hash) : null;
    if (chapter) observer.observe(chapter);
  }
}
