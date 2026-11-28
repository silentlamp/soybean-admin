<script setup lang="ts">
import { computed, h, ref } from 'vue';
import { NButton, NSpace, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { getOperations } from '@/service/api/console';
import type { ManagedApp } from '@/service/api/console';
import { deleteAppGrant, listAppGrants, listMembers, saveAppGrant } from '@/service/api/console-admin';
import type { AppAccess, AppGrant, GrantInput, WriteScope } from '@/service/api/console-admin';
import { allPages, useConsoleQuery } from '@/hooks/common/console';
import ConsoleConfirm from '@/components/console/console-confirm.vue';

const props = defineProps<{ app: ManagedApp }>();
const page = ref(1);
const size = 15;
const { data, loading, error, refresh } = useConsoleQuery(signal =>
  listAppGrants(props.app.id, page.value, size, signal)
);
const open = ref(false);
const saving = ref(false);
const saveError = ref('');
const editing = ref<AppGrant>();
const target = ref<AppGrant>();
const removeOpen = ref(false);
const userId = ref<string | null>(null);
const access = ref<AppAccess>('read');
const writeScope = ref<WriteScope>('selected');
const operationIds = ref<string[]>([]);

const {
  data: members,
  loading: membersLoading,
  error: membersError
} = useConsoleQuery(signal => {
  if (!open.value || editing.value) return undefined;
  return allPages(current => listMembers(props.app.workspaceId, current, 100, signal), signal);
});
const membersOptions = computed(() =>
  (members.value ?? [])
    .filter(member => member.role === '2')
    .map(member => ({
      value: member.userId,
      label: member.email
    }))
);
const selectedPolicy = computed(() => access.value === 'write' && writeScope.value === 'selected');
const {
  data: catalog,
  loading: catalogLoading,
  error: catalogError,
  refresh: reloadCatalog
} = useConsoleQuery(signal =>
  open.value && selectedPolicy.value && props.app.enabled ? getOperations(props.app.id, signal) : undefined
);
const liveOperations = computed(() => (catalog.value?.operations ?? []).filter(op => op.requiredAccess === 'write'));
const operationOptions = computed(() => [
  ...liveOperations.value.map(op => ({ value: op.id, label: `${op.name} (${op.id})` })),
  ...operationIds.value
    .filter(id => !liveOperations.value.some(op => op.id === id))
    .map(id => ({ value: id, label: `${id} (unavailable)` }))
]);
const canSave = computed(
  () =>
    Boolean(userId.value) &&
    (!selectedPolicy.value ||
      (Boolean(catalog.value) &&
        operationIds.value.length > 0 &&
        operationIds.value.every(id => liveOperations.value.some(op => op.id === id))))
);

function openEditor(grant?: AppGrant) {
  editing.value = grant;
  userId.value = grant?.userId ?? null;
  access.value = grant?.access ?? 'read';
  writeScope.value = grant?.writeScope ?? 'selected';
  operationIds.value = [...(grant?.allowedOperationIds ?? [])];
  saveError.value = '';
  open.value = true;
}

async function save() {
  if (!userId.value || !canSave.value || saving.value) return;
  const payload: GrantInput = { userId: userId.value, access: access.value };
  if (access.value === 'write') {
    payload.writeScope = writeScope.value;
    if (selectedPolicy.value) payload.allowedOperationIds = operationIds.value;
  }
  saving.value = true;
  saveError.value = '';
  const result = await saveAppGrant(props.app.id, payload);
  saving.value = false;
  if (result.error) {
    saveError.value = result.error.message;
    return;
  }
  open.value = false;
  refresh();
  window.$message?.success('App grant saved.');
}

function revoked() {
  if (data.value?.content?.length === 1 && page.value > 1) page.value -= 1;
  refresh();
  window.$message?.success('App grant revoked.');
}

const columns: DataTableColumns<AppGrant> = [
  { title: 'Workspace member', key: 'email', minWidth: 200, ellipsis: { tooltip: true } },
  {
    title: 'Access',
    key: 'access',
    width: 115,
    render: row =>
      h(NTag, { size: 'small', round: true, bordered: false, type: row.access === 'write' ? 'warning' : 'info' }, () =>
        row.access === 'write' ? 'Read + write' : 'Read only'
      )
  },
  {
    title: 'Write operations',
    key: 'writeScope',
    minWidth: 250,
    ellipsis: { tooltip: true },
    render: row => {
      if (row.access === 'read') return '—';
      return row.writeScope === 'all' ? 'All write operations' : (row.allowedOperationIds ?? []).join(', ');
    }
  },
  {
    title: 'Actions',
    key: 'actions',
    width: 148,
    render: row =>
      h(NSpace, { size: 4, wrap: false }, () => [
        h(NButton, { size: 'small', tertiary: true, onClick: () => openEditor(row) }, () => 'Edit grant'),
        h(
          NButton,
          {
            size: 'small',
            quaternary: true,
            type: 'error',
            onClick: () => {
              target.value = row;
              removeOpen.value = true;
            }
          },
          () => 'Revoke'
        )
      ])
  }
];
</script>

<template>
  <NCard title="Explicit app grants" :bordered="false" class="card-wrapper">
    <template #header-extra><NButton type="primary" @click="openEditor()">Grant access</NButton></template>
    <NText depth="3" class="mb-16px block">
      Grants apply to workspace members. Platform admins and workspace leads inherit access.
    </NText>
    <NAlert v-if="error" type="error" role="alert" class="mb-12px">
      {{ error }}
      <NButton text @click="refresh">Retry</NButton>
    </NAlert>
    <NDataTable
      remote
      :columns="columns"
      :data="data?.content ?? []"
      :loading="loading"
      :row-key="row => row.userId"
      :scroll-x="715"
      :pagination="{ page, pageSize: size, itemCount: data?.totalElements ?? 0 }"
      @update:page="page = $event"
    >
      <template #empty><NEmpty description="No explicit app grants" /></template>
    </NDataTable>
    <NDrawer v-model:show="open" :width="470" style="max-width: 100vw" :mask-closable="!saving" :close-on-esc="!saving">
      <NDrawerContent :title="editing ? 'Edit app grant' : 'Grant app access'" :closable="!saving">
        <NForm @submit.prevent="save">
          <NAlert v-if="saveError || membersError" type="error" role="alert" class="mb-12px">
            {{ saveError || membersError }}
          </NAlert>
          <NFormItem label="Workspace member">
            <NText v-if="editing">{{ editing.email }}</NText>
            <NSelect
              v-else
              v-model:value="userId"
              filterable
              :loading="membersLoading"
              :options="membersOptions"
              placeholder="Select workspace member"
              aria-label="Workspace member"
            >
              <template #empty>
                <RouterLink :to="{ name: 'workspaces', query: { workspace: app.workspaceId } }">
                  Add a member in Workspaces
                </RouterLink>
              </template>
            </NSelect>
          </NFormItem>
          <NFormItem label="Access level">
            <NSelect
              v-model:value="access"
              aria-label="Access level"
              :options="[
                { label: 'Read only', value: 'read' },
                { label: 'Read and write', value: 'write' }
              ]"
            />
          </NFormItem>
          <NFormItem v-if="access === 'write'" label="Write scope">
            <NRadioGroup v-model:value="writeScope">
              <NSpace vertical>
                <NRadio value="selected">Selected operations</NRadio>
                <NRadio value="all">All write operations, including future operations</NRadio>
              </NSpace>
            </NRadioGroup>
          </NFormItem>
          <NAlert v-if="selectedPolicy && (!app.enabled || catalogError)" type="warning" class="mb-12px">
            {{ app.enabled ? catalogError : 'Enable this app to load its write operations.' }}
            <NButton v-if="app.enabled" text @click="reloadCatalog">Retry</NButton>
          </NAlert>
          <NFormItem v-if="selectedPolicy" label="Allowed write operations">
            <NSelect
              v-model:value="operationIds"
              multiple
              filterable
              :options="operationOptions"
              :loading="catalogLoading"
              aria-label="Allowed write operations"
              placeholder="Select operations"
            >
              <template #empty>This application exposes no write operations.</template>
            </NSelect>
          </NFormItem>
          <NButton type="primary" attr-type="submit" :disabled="!canSave" :loading="saving">Save grant</NButton>
        </NForm>
      </NDrawerContent>
    </NDrawer>
    <ConsoleConfirm
      v-if="target"
      v-model:show="removeOpen"
      title="Revoke app access?"
      :message="`Remove the explicit grant for ${target.email}?`"
      :action="() => deleteAppGrant(app.id, target!.userId)"
      @completed="revoked"
    />
  </NCard>
</template>
