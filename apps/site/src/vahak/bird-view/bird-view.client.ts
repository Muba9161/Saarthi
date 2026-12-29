import largePicture from '../../images/vahak/bird-view.webp';
import smallPicture from '../../images/vahak/bird-view-640.webp';
import { find, findAll, loadPictureWhenNear } from '../../shared/dom';

/** Lights up the side of the vehicle the visitor chooses. */
export function startBirdView(): void {
  const picture = find<SVGSVGElement>('#bird-view-picture');
  const text = find('#bird-view-text');
  const buttons = findAll('.side-buttons button');
  if (!picture || !text) return;

  const pixels = picture.getBoundingClientRect().width * window.devicePixelRatio;
  loadPictureWhenNear(picture, pixels > 700 ? largePicture : smallPicture);

  for (const button of buttons) {
    button.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      picture.setAttribute('class', button.dataset.side ?? 'all');
      text.textContent = button.dataset.text ?? '';
    });
  }
}
