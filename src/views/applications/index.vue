<script setup lang="ts">
import { computed, h, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { NButton, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { listApps } from '@/service/api/console';
import type { ManagedApp } from '@/service/api/console';
import { useConsoleQuery, useWorkspaceScope } from '@/hooks/common/console';
import ConsolePage from '@/components/console/console-page.vue';
import AppDetails from './modules/app-details.vue';
import AppEditor from './modules/app-editor.vue';

const route = useRoute();
const router = useRouter();
const {
  selected,
  options,
  select,
  loading: workspaceLoading,
  error: workspaceError,
  refresh: refreshWorkspaces
} = useWorkspaceScope();
const appId = computed(() => (typeof route.query.app === 'string' ? route.query.app : undefined));
const page = ref(1);
const size = 15;
const editorOpen = ref(false);

watch(
  () => selected.value?.id,
  () => {
    page.value = 1;
    editorOpen.value = false;
  },
  { flush: 'sync' }
);

const { data, error, loading, refresh } = useConsoleQuery(signal =>
  selected.value && !appId.value ? listApps(selected.value.id, page.value, size, signal) : undefined
);
const filter = ref('');
const rows = computed(() => {
  const search = filter.value.trim().toLowerCase();
  return (data.value?.content ?? []).filter(row => `${row.name} ${row.slug}`.toLowerCase().includes(search));
});

function openApp(app: ManagedApp) {
  void router.push({ name: 'applications', query: { workspace: app.workspaceId || selected.value?.id, app: app.id } });
}

function closeApp() {
  void router.replace({ query: { ...route.query, app: undefined } });
}

function refreshAll() {
  refreshWorkspaces();
  refresh();
}

const columns: DataTableColumns<ManagedApp> = [
  {
    title: 'Application',
    key: 'name',
    minWidth: 230,
    render: row =>
      h('div', { class: 'min-w-0' }, [
        h(
          NButton,
          { text: true, type: 'primary', class: 'font-semibold', onClick: () => openApp(row) },
          () => row.name
        ),
        h('div', { class: 'text-12px opacity-65' }, row.slug)
      ])
  },
  {
    title: 'Status',
    key: 'enabled',
    width: 110,
    render: row =>
      h(NTag, { size: 'small', round: true, bordered: false, type: row.enabled ? 'success' : 'default' }, () =>
        row.enabled ? 'Enabled' : 'Disabled'
      )
  },
  {
    title: 'Your access',
    key: 'access',
    width: 140,
    render: row => (row.access === 'write' ? 'Read + write' : 'Read only')
  },
  {
    title: 'Backend',
    key: 'backendBaseUrl',
    minWidth: 210,
    ellipsis: { tooltip: true },
    render: row => row.backendBaseUrl || '—'
  },
  {
    title: 'Actions',
    key: 'actions',
    width: 130,
    render: row => h(NButton, { size: 'small', secondary: true, onClick: () => openApp(row) }, () => 'Open app')
  }
];
</script>

<template>
  <ConsolePage
    title="Applications"
    description="Open app operations, manage integrations, and assign access."
    icon="mdi:apps"
  >
    <template #actions>
      <NSelect
        :value="selected?.id"
        :options="options"
        filterable
        :loading="workspaceLoading"
        aria-label="Workspace"
        placeholder="Select workspace"
        class="w-210px"
        @update:value="select"
      />
      <NButton v-if="selected?.canManage && !appId" type="primary" @click="editorOpen = true">
        <template #icon><SvgIcon icon="mdi:plus" /></template>
        Register app
      </NButton>
    </template>
    <NAlert v-if="workspaceError" type="error" role="alert">{{ workspaceError }}</NAlert>
    <AppDetails v-if="appId" :key="appId" :app-id="appId" @close="closeApp" @changed="refreshAll" />
    <NCard v-else :bordered="false" class="card-wrapper">
      <div class="mb-14px flex flex-wrap items-center justify-between gap-8px">
        <div>
          <h2 class="m-0 text-19px font-semibold">
            {{ selected?.name ? `${selected.name} applications` : 'Application directory' }}
          </h2>
          <NText v-if="data" depth="3">{{ data.totalElements }} available</NText>
        </div>
        <div class="flex flex-wrap gap-8px">
          <NInput
            v-model:value="filter"
            class="w-220px max-w-full"
            clearable
            placeholder="Filter this page"
            aria-label="Filter applications"
          >
            <template #prefix><SvgIcon icon="mdi:magnify" /></template>
          </NInput>
          <NButton secondary :loading="loading" @click="refreshAll">
            <template #icon><SvgIcon icon="mdi:refresh" /></template>
            Refresh
          </NButton>
        </div>
      </div>
      <NAlert v-if="error" type="error" role="alert" class="mb-12px">{{ error }}</NAlert>
      <NDataTable
        v-if="selected"
        remote
        :columns="columns"
        :data="rows"
        :row-key="row => row.id"
        :loading="loading"
        :scroll-x="820"
        :pagination="{ page, pageSize: size, itemCount: data?.totalElements ?? 0 }"
        @update:page="page = $event"
      >
        <template #empty>
          <NEmpty :description="filter ? 'No matches on this page' : 'No applications available'" />
        </template>
      </NDataTable>
      <NEmpty v-else-if="!workspaceLoading" description="Select a workspace to view applications">
        <template #extra><RouterLink :to="{ name: 'workspaces' }">Open workspaces</RouterLink></template>
      </NEmpty>
    </NCard>
    <AppEditor
      v-if="selected?.canManage"
      :key="selected.id"
      v-model:show="editorOpen"
      :workspace-id="selected.id"
      @saved="openApp"
    />
  </ConsolePage>
</template>
