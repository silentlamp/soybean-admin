import { getServiceBaseURL } from '@/utils/service';
import { useAuthStore } from '@/store/modules/auth';
import { getRefreshToken, getSessionVersion, getToken, saveAuthTokens } from '@/store/modules/auth/shared';

interface RequestOptions {
  url: string;
  method?: string;
  data?: unknown;
  params?: Record<string, string | number>;
  anonymous?: boolean;
  signal?: AbortSignal;
}

interface FieldError {
  field: string;
  code: string;
  params: unknown[];
}

export interface ApiError {
  code: string;
  message: string;
  fields?: FieldError[];
}

type Result<T> = { data: T; error: null } | { data: null; error: ApiError };

interface Envelope<T> {
  success: boolean;
  code: string;
  message: string;
  data: T;
  error?: { fieldErrors?: FieldError[] };
}

interface TokenPair {
  access_token: string;
  refresh_token: string;
}

const isDevProxy = import.meta.env.DEV && import.meta.env.VITE_HTTP_PROXY === 'Y';
const { baseURL } = getServiceBaseURL(import.meta.env, isDevProxy);
let refreshing: { token: string; promise: Promise<boolean> } | undefined;

async function send<T>(options: RequestOptions, accessToken: string): Promise<Result<T>> {
  const params = new URLSearchParams();
  Object.entries(options.params ?? {}).forEach(([key, value]) => params.set(key, String(value)));
  const query = params.size ? `?${params}` : '';
  try {
    const response = await fetch(`${baseURL}${options.url}${query}`, {
      method: options.method ?? 'GET',
      signal: options.signal,
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(options.data !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
      },
      body: options.data === undefined ? undefined : JSON.stringify(options.data)
    });
    const payload = (await response.json().catch(() => null)) as Envelope<T> | null;
    if (response.ok && payload?.success && payload.code === 'M0000') {
      return { data: payload.data, error: null };
    }
    return {
      data: null,
      error: {
        code: payload?.code || String(response.status),
        message: payload?.message || `Control Plane returned HTTP ${response.status}.`,
        fields: payload?.error?.fieldErrors
      }
    };
  } catch {
    return {
      data: null,
      error: options.signal?.aborted
        ? { code: 'cancelled', message: 'Request cancelled.' }
        : { code: 'network', message: 'Could not reach Control Plane. Try again.' }
    };
  }
}

async function refresh(expired: string): Promise<boolean> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return false;
  if (refreshing?.token === refreshToken) return refreshing.promise;

  const promise = send<TokenPair>({ url: '/auth/refresh', method: 'POST', data: { refresh_token: refreshToken } }, '')
    .then(({ data }) => {
      if (!data || getRefreshToken() !== refreshToken || getToken() !== expired) return false;
      saveAuthTokens({ token: data.access_token, refreshToken: data.refresh_token });
      return true;
    })
    .finally(() => {
      if (refreshing?.token === refreshToken) refreshing = undefined;
    });
  refreshing = { token: refreshToken, promise };
  return promise;
}

export async function request<T>(options: RequestOptions): Promise<Result<T>> {
  const original = options.anonymous ? '' : getToken();
  const version = getSessionVersion();
  let result = await send<T>(options, original);
  if (original && getSessionVersion() !== version) {
    return { data: null, error: { code: 'cancelled', message: 'Session changed.' } };
  }
  if (!original || !result.error) return result;

  if (result.error.code === 'M0201' && !options.signal?.aborted) {
    const changed = original !== getToken();
    const canRetry = changed ? Boolean(getToken()) : await refresh(original);
    if (canRetry && getSessionVersion() === version) {
      result = await send<T>(options, getToken());
    }
  }

  if (['M0200', 'M0201', 'M0202', 'M0252'].includes(result.error?.code ?? '') && getSessionVersion() === version) {
    void useAuthStore().resetStore();
  }
  if (getSessionVersion() !== version && !result.error) {
    return { data: null, error: { code: 'cancelled', message: 'Session changed.' } };
  }
  return result;
}
