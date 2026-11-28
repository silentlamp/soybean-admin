import { request } from '../request';

interface TokenPair {
  access_token: string;
  refresh_token: string;
}

interface Operator {
  id: string;
  email: string;
  roles: string[];
  canManagePlatform: boolean;
  passwordChangeRequired: boolean;
}

export function fetchLogin(email: string, password: string) {
  return request<TokenPair>({ url: '/auth/login', method: 'POST', data: { email, password }, anonymous: true });
}

export function fetchGetUserInfo() {
  return request<Operator>({ url: '/auth/me' });
}

export function fetchChangePassword(currentPassword: string, password: string) {
  return request({ url: '/auth/me/password', method: 'PUT', data: { currentPassword, password } });
}

export function fetchLogout() {
  return request({ url: '/auth/logout', method: 'POST' });
}
