import { request } from '../request';

export interface Workspace {
  id: string;
  slug: string;
  name: string;
  description?: string;
  canManage: boolean;
  role?: '1' | '2';
  memberCount?: number;
  appCount?: number;
  enabledAppCount?: number;
  createdAt: string;
}

export interface ManagedApp {
  id: string;
  slug: string;
  name: string;
  workspaceId: string;
  backendBaseUrl?: string;
  authBasePath?: string;
  canManage: boolean;
  enabled: boolean;
  access: 'read' | 'write';
}

export interface Page<T> {
  content: T[] | null;
  totalElements: number;
}

export type DirectoryApp = Pick<ManagedApp, 'id' | 'slug' | 'name' | 'workspaceId' | 'enabled' | 'access'> & {
  workspaceName: string;
};

export function listAppDirectory(
  params: { page: number; size: number; search?: string; workspaceId?: string; status?: string },
  signal: AbortSignal
) {
  return request<Page<DirectoryApp> & { enabledCount: number }>({ url: '/apps', params, signal });
}

export interface Descriptor {
  protocolVersion: string;
  name: string;
  appId: string;
  version: string;
}

export interface Operation {
  id: string;
  name: string;
  path: string;
  requiredAccess: 'read' | 'write';
  requestSchema: Record<string, unknown>;
}

export interface Invocation {
  pathParameters?: Record<string, string>;
  query?: Record<string, string>;
  body?: unknown;
  idempotencyKey?: string;
}

export function listWorkspaces(page: number, size: number, signal: AbortSignal) {
  return request<Page<Workspace>>({ url: '/workspaces', params: { page, size }, signal });
}

export function createWorkspace(data: { slug: string; name: string; description?: string }) {
  return request<Workspace>({ url: '/workspaces', method: 'POST', data });
}

export function registerApp(
  workspaceId: string,
  data: { slug: string; name: string; backendBaseUrl: string; authBasePath?: string; enabled?: boolean }
) {
  return request<ManagedApp>({ url: `/workspaces/${encodeURIComponent(workspaceId)}/apps`, method: 'POST', data });
}

export function getDescriptor(appId: string, signal: AbortSignal) {
  return request<Descriptor>({ url: `/apps/${encodeURIComponent(appId)}/macp/descriptor`, signal });
}

export function getOperations(appId: string, signal: AbortSignal) {
  return request<{ operations: Operation[] }>({ url: `/apps/${encodeURIComponent(appId)}/macp/operations`, signal });
}

export function invokeOperation<T = unknown>(
  appId: string,
  operationId: string,
  data: Invocation,
  signal?: AbortSignal
) {
  return request<T>({
    url: `/apps/${encodeURIComponent(appId)}/macp/operations/${encodeURIComponent(operationId)}/invoke`,
    method: 'POST',
    data,
    signal
  });
}
