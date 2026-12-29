/**
 * Set in the browser's storage by the Vahak app while somebody is signed in,
 * and read by the public Vahak page on the same address, which sends them on
 * to the app. `apps/site` writes the key into its page as text; its tests hold
 * that copy to this one.
 */
export const SIGNED_IN_HINT_KEY = 'vahak.signed-in';
