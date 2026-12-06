import { fields, fieldsList } from './contract.js';
import type { JellyfinHttp } from './http.js';
import { parseUser } from './parse.js';
import type { JellyfinUser, SignInResult, SystemInfo } from './types.js';

// Sign-in, users and the server's identity (#13).

/**
 * Signs a person in with their own Jellyfin name and password (GUI sign-in, POST /Users/AuthenticateByName). Sent
 * once and without GGTV's API key; a wrong password is a JellyfinError of kind 'http' with status 401.
 */
export async function signIn(http: JellyfinHttp, username: string, password: string): Promise<SignInResult> {
  const answer = await http.send('POST', '/Users/AuthenticateByName', {
    body: { Username: username, Pw: password },
    anonymous: true,
  });
  const f = fields(answer, 'POST /Users/AuthenticateByName');
  return { user: parseUser(f.obj('User')), accessToken: f.str('AccessToken') };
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
