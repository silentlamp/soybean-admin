import type { Identity } from '@/service/api/console-admin';

export const platformRoles = [
  { label: 'Platform admin', value: '1' },
  { label: 'Operator', value: '2' }
];
export const workspaceRoles = [
  { label: 'Workspace lead', value: '1' },
  { label: 'Member', value: '2' }
];

const formattedDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function formatConsoleDate(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getUTCFullYear() > 1 ? formattedDate.format(date) : '—';
}

export function identityName(identity: Identity) {
  return [identity.firstName, identity.lastName].filter(Boolean).join(' ') || identity.email;
}

const auditLabels: Record<string, string> = {
  'app.macp.invoke': 'Run MACP operation',
  'app.macp.operations': 'Discover MACP operations',
  'app.macp.catalog': 'Discover MACP operations',
  'app.macp.descriptor': 'Read application descriptor',
  'app.access.upsert': 'Save application grant',
  'app.access.delete': 'Revoke application grant',
  'operator.create': 'Create operator',
  'operator.update': 'Update operator',
  'operator.role.update': 'Change platform role',
  'operator.password.reset': 'Reset operator password',
  'operator.delete': 'Remove operator'
};

export function auditLabel(action: string) {
  return auditLabels[action] ?? action;
}
