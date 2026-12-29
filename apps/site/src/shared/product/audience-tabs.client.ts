import { findAll } from '../dom';

const STEPS: Readonly<Record<string, number>> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

/** "Who it is for": one tab for each kind of person, also with the arrow keys. */
export function startAudienceTabs(): void {
  for (const tabList of findAll('[role=tablist]')) {
    const tabs = findAll('[role=tab]', tabList);

    const select = (index: number, { focus = false } = {}): void => {
      const chosen = tabs[(index + tabs.length) % tabs.length];
      for (const tab of tabs) {
        const selected = tab === chosen;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        const panel = document.getElementById(tab.getAttribute('aria-controls') ?? '');
        if (panel) panel.hidden = !selected;
      }
      if (focus) chosen?.focus();
    };

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => select(index));
      tab.addEventListener('keydown', (event) => {
        const step = STEPS[event.key];
        if (step === undefined) return;
        event.preventDefault();
        select(index + step, { focus: true });
      });
    });
  }
}
