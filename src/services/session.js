// Sign-out helpers. Besides ending the session they forget the delivery details
// remembered from the last checkout, so nothing personal is left on a shared computer.
import { authClient } from '../lib/authClient';
import { remove } from './storage';

const forgetLocalDetails = () => remove('customer');

export async function signOutHere() {
  await authClient.signOut();
  forgetLocalDetails();
}

/** Ends every session for this account, including this one. */
export async function signOutEverywhere() {
  await authClient.revokeSessions();
  // The session is already gone server-side; this clears the cookie and the client's cached session.
  await authClient.signOut().catch(() => {});
  forgetLocalDetails();
}
