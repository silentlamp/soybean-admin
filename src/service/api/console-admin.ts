import { request } from '../request';
import type { ManagedApp, Page, Workspace } from './console';

export type Role = '1' | '2';
export type AppAccess = 'read' | 'write';
export type WriteScope = 'all' | 'selected';

export interface WorkspaceInput {
  name: string;
  slug: string;
  description: string;
}

export interface AppInput {
  name: string;
  slug: string;
  backendBaseUrl: string;
  authBasePath: string;
  enabled: boolean;
}

export interface Identity {
  email: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
}

export interface Member extends Identity {
  userId: string;
  role: Role;
  appCount: number;
  writableAppCount: number;
  joinedAt: string;
}

export interface Candidate extends Identity {
  id: string;
}

export interface GrantInput {
  userId: string;
  access: AppAccess;
  writeScope?: WriteScope;
  allowedOperationIds?: string[];
}

export interface AppGrant extends GrantInput {
  email: string;
}

export interface Operator extends Identity {
  id: string;
  platformRole: Role;
  enabled: boolean;
  emailVerified: boolean;
  workspaceCount: number;
  appCount: number;
  lastSeenAt?: string;
}

interface OperatorSummary {
  total: number;
  admins: number;
  members: number;
  enabled: number;
  disabled: number;
  workspaceLeads: number;
  withAppAccess: number;
}

export interface AccountUpdate {
  email: string;
  firstName: string;
  lastName: string;
  enabled: boolean;
  emailVerified: boolean;
}

export interface AccountCreate extends Omit<AccountUpdate, 'enabled'> {
  platformRole: Role;
  password: string;
  temporary: boolean;
}

export interface AuditEntry {
  id: string;
  action: string;
  status: '1' | '2';
  appId?: string;
  workspaceId?: string;
  actorUserId?: string;
  requestId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

const workspace = (id: string) => `/workspaces/${encodeURIComponent(id)}`;
const app = (id: string) => `/apps/${encodeURIComponent(id)}`;
const accounts = '/auth/operators';
const account = (id: string) => `${accounts}/${encodeURIComponent(id)}`;

export function updateWorkspace(id: string, data: WorkspaceInput) {
  return request<Workspace>({ url: workspace(id), method: 'PUT', data });
}

export function deleteWorkspace(id: string) {
  return request({ url: workspace(id), method: 'DELETE' });
}

export function listMembers(id: string, page: number, size: number, signal: AbortSignal) {
  return request<Page<Member>>({ url: `${workspace(id)}/members`, params: { page, size }, signal });
}

export function searchMemberCandidates(id: string, search: string, signal: AbortSignal) {
  return request<{ content: Candidate[] | null }>({
    url: `${workspace(id)}/members/candidates`,
    params: { search },
    signal
  });
}

export function saveMember(id: string, userId: string, role: Role) {
  return request({ url: `${workspace(id)}/members`, method: 'PUT', data: { userId, role } });
}

export function deleteMember(id: string, userId: string) {
  return request({ url: `${workspace(id)}/members/users/${encodeURIComponent(userId)}`, method: 'DELETE' });
}

export function getApp(id: string, signal: AbortSignal) {
  return request<ManagedApp>({ url: app(id), signal });
}

export function updateApp(id: string, data: AppInput) {
  return request<ManagedApp>({ url: app(id), method: 'PUT', data });
}

export function deleteApp(id: string) {
  return request({ url: app(id), method: 'DELETE' });
}

export function getAppHealth(id: string, signal: AbortSignal) {
  return request<{ ok: boolean; status: number }>({ url: `${app(id)}/health`, signal });
}

export function listAppGrants(id: string, page: number, size: number, signal: AbortSignal) {
  return request<Page<AppGrant>>({ url: `${app(id)}/access`, params: { page, size }, signal });
}

export function saveAppGrant(id: string, data: GrantInput) {
  return request({ url: `${app(id)}/access`, method: 'PUT', data });
}

export function deleteAppGrant(id: string, userId: string) {
  return request({ url: `${app(id)}/access/users/${encodeURIComponent(userId)}`, method: 'DELETE' });
}

export function listOperators(params: Record<string, string | number>, signal: AbortSignal) {
  return request<Page<Operator> & { summary: OperatorSummary }>({ url: accounts, params, signal });
}

export function createOperator(data: AccountCreate) {
  return request<{ id: string }>({ url: accounts, method: 'POST', data });
}

export function updateOperator(id: string, data: AccountUpdate) {
  return request({ url: account(id), method: 'PUT', data });
}

export function updateOperatorRole(id: string, platformRole: Role) {
  return request({ url: `${account(id)}/role`, method: 'PUT', data: { platformRole } });
}

export function resetOperatorPassword(id: string, password: string, temporary: boolean) {
  return request({ url: `${account(id)}/password`, method: 'PUT', data: { password, temporary } });
}

export function deleteOperator(id: string) {
  return request({ url: account(id), method: 'DELETE' });
}

export function listAudit(params: Record<string, string | number>, signal: AbortSignal) {
  return request<Page<AuditEntry>>({ url: '/audit-logs', params, signal });
}
