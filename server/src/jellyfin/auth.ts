import { fields, fieldsList } from './contract.js';
import type { JellyfinHttp } from './http.js';
import { parseUser } from './parse.js';
import type { JellyfinUser, SignInResult, SystemInfo } from './types.js';

// Sign-in, users and the server's identity (#13).

/**
 * Signs a person in with their own Jellyfin name and password (GUI sign-in, POST /Users/AuthenticateByName). Sent
 * once and without GGTV's API key; a wrong password is a JellyfinError of kind 'http' with status 401. deviceId is the
 * browser session's own id: Jellyfin ends a person's earlier sessions on the same device id, so each place they sign
 * in from needs its own, or signing in on a laptop would sign their phone out.
 */
export async function signIn(
  http: JellyfinHttp,
  username: string,
  password: string,
  deviceId: string,
): Promise<SignInResult> {
  if (deviceId.trim() === '') {
    throw new RangeError('signIn needs the device id of the browser session signing in');
  }
  const answer = await http.send('POST', '/Users/AuthenticateByName', {
    body: { Username: username, Pw: password },
    anonymous: true,
    deviceId,
  });
  const f = fields(answer, 'POST /Users/AuthenticateByName');
  return { user: parseUser(f.obj('User')), accessToken: f.str('AccessToken') };
}

/** Ends a person's own Jellyfin session (POST /Sessions/Logout). Sent once, with their token and never the API key. */
export async function signOut(http: JellyfinHttp, accessToken: string): Promise<void> {
  await http.send('POST', '/Sessions/Logout', { accessToken });
}

/** Every Jellyfin user (GET /Users), with whether each is an administrator. */
export async function getUsers(http: JellyfinHttp): Promise<JellyfinUser[]> {
  const answer = await http.getJson('/Users');
  return fieldsList(answer, 'GET /Users').map(parseUser);
}

/** The server's id, name and version (GET /System/Info/Public), for the connection check. */
export async function getSystemInfo(http: JellyfinHttp): Promise<SystemInfo> {
  const f = fields(await http.getJson('/System/Info/Public'), 'GET /System/Info/Public');
  return { id: f.str('Id'), serverName: f.str('ServerName'), version: f.str('Version') };
}
