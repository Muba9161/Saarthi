import { SIGNED_IN_HINT_KEY } from '@saarthi/shared';

/**
 * Sends somebody who is signed in here straight to the app, as this address
 * always did. The app writes the note and checks the real session itself, so a
 * stale one only shows them the log in page. It runs in the head, before
 * anything is drawn; with storage blocked they see the website.
 */
export const OPEN_APP_WHEN_SIGNED_IN = `try{if(localStorage.getItem('${SIGNED_IN_HINT_KEY}')){document.documentElement.hidden=true;location.replace('/login')}}catch{}`;
