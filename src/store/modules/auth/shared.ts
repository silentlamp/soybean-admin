import { localStg } from '@/utils/storage';

const ACCESS_TOKEN = 'mirai-console:access-token';
const REFRESH_TOKEN = 'mirai-console:refresh-token';
let sessionVersion = 0;

export function getSessionVersion() {
  return sessionVersion;
}

export function startAuthSession(tokens: Api.Auth.LoginToken) {
  sessionVersion += 1;
  saveAuthTokens(tokens);
}

export function getToken() {
  return sessionStorage.getItem(ACCESS_TOKEN) || '';
}

export function getRefreshToken() {
  return sessionStorage.getItem(REFRESH_TOKEN) || '';
}

export function saveAuthTokens(tokens: Api.Auth.LoginToken) {
  sessionStorage.setItem(ACCESS_TOKEN, tokens.token);
  sessionStorage.setItem(REFRESH_TOKEN, tokens.refreshToken);
}

export function clearAuthStorage() {
  sessionVersion += 1;
  sessionStorage.removeItem(ACCESS_TOKEN);
  sessionStorage.removeItem(REFRESH_TOKEN);
  localStg.remove('token');
  localStg.remove('refreshToken');
}
