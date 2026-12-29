import { SIGNED_IN_HINT_KEY } from '@saarthi/shared';

/**
 * A note in this browser that somebody is signed in here.
 *
 * The public Vahak page is a static page that cannot ask the API who is
 * visiting. It reads this note, and sends a signed-in person straight to the
 * app instead of showing them the website. It holds no identity and grants
 * nothing: the app checks the session itself on arrival.
 */
export function writeSignedInHint(signedIn: boolean): void {
  try {
    if (signedIn) window.localStorage.setItem(SIGNED_IN_HINT_KEY, '1');
    else window.localStorage.removeItem(SIGNED_IN_HINT_KEY);
  } catch {
    // Storage blocked: they see the website first and sign in from there.
  }
}
