<script setup lang="ts">
import { computed, h, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { NButton, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { listAudit } from '@/service/api/console-admin';
import type { AuditEntry } from '@/service/api/console-admin';
import { useConsoleQuery, useWorkspaceScope } from '@/hooks/common/console';
import ConsolePage from '@/components/console/console-page.vue';
import { auditLabel, formatConsoleDate } from '@/components/console/labels';

const route = useRoute();
const { options, select, loading: workspaceLoading } = useWorkspaceScope('all');
const workspaceId = computed(() => (typeof route.query.workspace === 'string' ? route.query.workspace : ''));
const page = ref(1);
const size = 20;
const draft = reactive({ action: '', status: null as string | null });
const filters = ref({ action: '', status: '' });
const details = ref<AuditEntry>();
const open = ref(false);

watch(
  workspaceId,
  () => {
    page.value = 1;
  },
  { flush: 'sync' }
);
const { data, loading, error, refresh } = useConsoleQuery(signal =>
  listAudit({ ...filters.value, page: page.value, size, workspaceId: workspaceId.value }, signal)
);

function search() {
  page.value = 1;
  filters.value = { action: draft.action.trim(), status: draft.status ?? '' };
}

const columns: DataTableColumns<AuditEntry> = [
  { title: 'Action', key: 'action', minWidth: 215, render: row => auditLabel(row.action) },
  {
    title: 'Status',
    key: 'status',
    width: 95,
    render: row =>
      h(NTag, { size: 'small', round: true, bordered: false, type: row.status === '1' ? 'success' : 'error' }, () =>
        row.status === '1' ? 'Success' : 'Failed'
      )
  },
  { title: 'Time', key: 'createdAt', width: 170, render: row => formatConsoleDate(row.createdAt) },
  {
    title: 'Request ID',
    key: 'requestId',
    minWidth: 180,
    ellipsis: { tooltip: true },
    render: row => row.requestId || '—'
  },
  {
    title: 'Details',
    key: 'details',
    width: 105,
    render: row =>
      h(
        NButton,
        {
          tertiary: true,
          size: 'small',
          onClick: () => {
            details.value = row;
            open.value = true;
          }
        },
        () => 'View event'
      )
  }
];
</script>

<template>
  <ConsolePage
    title="Audit log"
    description="Inspect app operations and changes made by console operators."
    icon="mdi:clipboard-text-clock-outline"
  >
    <template #actions>
      <NButton secondary :loading="loading" @click="refresh">
        <template #icon><SvgIcon icon="mdi:refresh" /></template>
        Refresh
      </NButton>
    </template>
    <NCard :bordered="false" class="card-wrapper">
      <form class="mb-16px flex flex-wrap items-center gap-8px" @submit.prevent="search">
        <NSelect
          :value="workspaceId || null"
          :options="options"
          :loading="workspaceLoading"
          filterable
          clearable
          placeholder="All workspaces"
          aria-label="Workspace filter"
          class="w-185px"
          @update:value="select"
        />
        <NInput
          v-model:value="draft.action"
          clearable
          placeholder="Action, e.g. app.macp.invoke"
          aria-label="Action filter"
          class="w-245px max-w-full"
        />
        <NSelect
          v-model:value="draft.status"
          clearable
          :options="[
            { label: 'Success', value: '1' },
            { label: 'Failed', value: '2' }
          ]"
          placeholder="Status"
          aria-label="Status filter"
          class="w-115px"
        />
        <NButton secondary type="primary" attr-type="submit">Filter</NButton>
      </form>
      <NAlert v-if="error" type="error" role="alert" class="mb-12px">{{ error }}</NAlert>
      <NDataTable
        remote
        :data="data?.content ?? []"
        :columns="columns"
        :row-key="row => row.id"
        :loading="loading || workspaceLoading"
        :scroll-x="765"
        :pagination="{ page, pageSize: size, itemCount: data?.totalElements ?? 0 }"
        @update:page="page = $event"
      >
        <template #empty><NEmpty description="No matching events" /></template>
      </NDataTable>
    </NCard>
    <NDrawer v-model:show="open" :width="520" style="max-width: 100vw">
      <NDrawerContent title="Audit event" closable>
        <NDescriptions v-if="details" label-placement="top" :column="1">
          <NDescriptionsItem label="Action">{{ details.action }}</NDescriptionsItem>
          <NDescriptionsItem label="Time">{{ formatConsoleDate(details.createdAt) }}</NDescriptionsItem>
          <NDescriptionsItem label="Operator ID">{{ details.actorUserId || '—' }}</NDescriptionsItem>
          <NDescriptionsItem label="Workspace ID">{{ details.workspaceId || '—' }}</NDescriptionsItem>
          <NDescriptionsItem label="Application ID">{{ details.appId || '—' }}</NDescriptionsItem>
          <NDescriptionsItem label="Request ID">{{ details.requestId || '—' }}</NDescriptionsItem>
          <NDescriptionsItem v-if="details.metadata" label="Metadata">
            <pre class="m-0 whitespace-pre-wrap break-all">{{ JSON.stringify(details.metadata, null, 2) }}</pre>
          </NDescriptionsItem>
        </NDescriptions>
      </NDrawerContent>
    </NDrawer>
  </ConsolePage>
</template>
