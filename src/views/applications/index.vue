<script setup lang="ts">
import { computed, h, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { NButton, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { listAppDirectory } from '@/service/api/console';
import type { DirectoryApp } from '@/service/api/console';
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
  workspaces,
  loading: workspaceLoading,
  error: workspaceError,
  refresh: refreshWorkspaces
} = useWorkspaceScope('all');
const appId = computed(() => (typeof route.query.app === 'string' ? route.query.app : undefined));
const search = computed(() => (typeof route.query.search === 'string' ? route.query.search : ''));
const status = computed(() =>
  route.query.status === 'enabled' || route.query.status === 'disabled' ? route.query.status : null
);
const queryWorkspace = computed(() => (typeof route.query.workspace === 'string' ? route.query.workspace : ''));
const searchDraft = ref(search.value);
const page = ref(1);
const size = ref(20);
const pageSizes = [10, 20, 50, 100];
const workspaceNames = computed(() => Object.fromEntries(workspaces.value.map(row => [row.id, row.name])));
const editorOpen = ref(false);
const workspacePickerOpen = ref(false);
const registrationWorkspace = ref<string | null>(null);
const allowedWorkspaces = computed(() => workspaces.value.filter(item => item.canManage));
const registrationOptions = computed(() => allowedWorkspaces.value.map(item => ({ label: item.name, value: item.id })));
const statusOptions = [
  { label: 'Enabled', value: 'enabled' },
  { label: 'Disabled', value: 'disabled' }
];
const itemCount = ref(0);

watch(search, value => {
  searchDraft.value = value;
});
watch(
  [queryWorkspace, search, status],
  () => {
    page.value = 1;
    itemCount.value = 0;
  },
  { flush: 'sync' }
);
const { data, error, loading, refresh } = useConsoleQuery(signal =>
  appId.value
    ? undefined
    : listAppDirectory(
        {
          page: page.value,
          size: size.value,
          search: search.value,
          status: status.value ?? '',
          workspaceId: queryWorkspace.value
        },
        signal
      )
);
watch(data, value => {
  if (!value) return;
  itemCount.value = value.totalElements;
  page.value = Math.min(page.value, Math.max(1, Math.ceil(value.totalElements / size.value)));
});

function updateFilter(key: 'search' | 'status', value: string | null) {
  void router.replace({ query: { ...route.query, [key]: value || undefined } });
}

function resetFilters() {
  searchDraft.value = '';
  void router.replace({ query: { ...route.query, workspace: undefined, search: undefined, status: undefined } });
}

function changePageSize(value: number) {
  page.value = 1;
  size.value = value;
}

function openApp(app: Pick<DirectoryApp, 'id'>) {
  void router.push({ name: 'applications', query: { ...route.query, app: app.id } });
}

function closeApp() {
  void router.replace({ query: { ...route.query, app: undefined } });
}

function refreshAll() {
  refreshWorkspaces();
  refresh();
}

function openRegistration() {
  const workspace = selected.value?.canManage
    ? selected.value
    : allowedWorkspaces.value.length === 1
      ? allowedWorkspaces.value[0]
      : undefined;
  registrationWorkspace.value = workspace?.id ?? null;
  if (workspace) editorOpen.value = true;
  else workspacePickerOpen.value = true;
}

function confirmWorkspace() {
  if (!registrationWorkspace.value) return;
  workspacePickerOpen.value = false;
  editorOpen.value = true;
}

const columns: DataTableColumns<DirectoryApp> = [
  {
    title: 'Application',
    key: 'name',
    minWidth: 215,
    render: row =>
      h('div', [
        h(
          NButton,
          { text: true, type: 'primary', class: 'font-semibold', onClick: () => openApp(row) },
          () => row.name
        ),
        h('div', { class: 'text-12px opacity-65' }, row.slug)
      ])
  },
  { title: 'Workspace', key: 'workspaceName', minWidth: 145, ellipsis: { tooltip: true } },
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
    width: 122,
    render: row => (row.access === 'write' ? 'Read + write' : 'Read only')
  },
  {
    title: 'Actions',
    key: 'actions',
    width: 110,
    render: row => h(NButton, { size: 'small', secondary: true, onClick: () => openApp(row) }, () => 'Open app')
  }
];
</script>

<template>
  <ConsolePage title="Applications" description="Find and manage apps across your workspaces." icon="mdi:apps">
    <template #actions>
      <NButton v-if="allowedWorkspaces.length && !appId" type="primary" @click="openRegistration">
        <template #icon><SvgIcon icon="mdi:plus" /></template>
        Register app
      </NButton>
    </template>
    <NAlert v-if="workspaceError" type="warning" role="alert">
      {{ workspaceError }}
      <NButton text @click="refreshWorkspaces">Retry workspace list</NButton>
    </NAlert>
    <AppDetails
      v-if="appId"
      :key="appId"
      :app-id="appId"
      :workspace-names="workspaceNames"
      @close="closeApp"
      @changed="refreshAll"
    />
    <template v-else>
      <NCard :bordered="false" size="small" class="card-wrapper">
        <form class="directory-filters" @submit.prevent="updateFilter('search', searchDraft.trim())">
          <NInput
            v-model:value="searchDraft"
            maxlength="120"
            clearable
            placeholder="Search app, slug or workspace"
            :input-props="{ 'aria-label': 'Search applications' }"
            @clear="updateFilter('search', null)"
          >
            <template #prefix><SvgIcon icon="mdi:magnify" /></template>
          </NInput>
          <NSelect
            :value="queryWorkspace || null"
            :options="options"
            filterable
            clearable
            :loading="workspaceLoading"
            placeholder="All workspaces"
            aria-label="Workspace filter"
            @update:value="select"
          />
          <NSelect
            :value="status"
            :options="statusOptions"
            clearable
            placeholder="All statuses"
            aria-label="Status filter"
            @update:value="updateFilter('status', $event)"
          />
          <NSpace :wrap="false">
            <NButton @click="resetFilters">Reset</NButton>
            <NButton type="primary" secondary attr-type="submit">Search</NButton>
          </NSpace>
        </form>
      </NCard>
      <NCard :bordered="false" size="small" class="card-wrapper">
        <div class="mb-16px flex flex-wrap items-center justify-between gap-12px">
          <div>
            <h2 class="m-0 text-19px font-semibold">
              {{ selected?.name || (queryWorkspace ? 'Workspace applications' : 'All applications') }}
            </h2>
            <NText v-if="data" depth="3">
              {{ data.totalElements }} {{ search || status ? 'matching apps' : 'apps' }}
            </NText>
          </div>
          <NButton secondary :loading="loading" @click="refreshAll">
            <template #icon><SvgIcon icon="mdi:refresh" /></template>
            Refresh
          </NButton>
        </div>
        <NAlert v-if="error" type="error" role="alert" class="mb-12px">
          {{ error }}
          <NButton text @click="refresh">Retry</NButton>
        </NAlert>
        <NDataTable
          remote
          :columns="columns"
          :data="data?.content ?? []"
          :row-key="row => row.id"
          :loading="loading"
          size="small"
          :scroll-x="720"
          :pagination="{ page, pageSize: size, itemCount, showSizePicker: true, pageSizes }"
          @update:page="page = $event"
          @update:page-size="changePageSize"
        >
          <template #empty>
            <NEmpty
              :description="
                error
                  ? 'Could not load applications'
                  : search || status || queryWorkspace
                    ? 'No matching applications'
                    : 'No applications available'
              "
            />
          </template>
        </NDataTable>
      </NCard>
    </template>
    <NModal
      v-model:show="workspacePickerOpen"
      preset="card"
      title="Register app"
      class="w-440px max-w-[calc(100vw-32px)]"
    >
      <NForm @submit.prevent="confirmWorkspace">
        <NFormItem label="Workspace">
          <NSelect
            v-model:value="registrationWorkspace"
            :options="registrationOptions"
            filterable
            placeholder="Choose the app's workspace"
            aria-label="Registration workspace"
          />
        </NFormItem>
        <NButton type="primary" attr-type="submit" :disabled="!registrationWorkspace">Continue</NButton>
      </NForm>
    </NModal>
    <AppEditor
      v-if="registrationWorkspace"
      :key="registrationWorkspace"
      v-model:show="editorOpen"
      :workspace-id="registrationWorkspace"
      @saved="openApp"
    />
  </ConsolePage>
</template>

<style scoped>
.directory-filters {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(140px, 1fr) minmax(130px, 0.7fr) auto;
  gap: 10px;
  align-items: center;
}
@container (max-width: 750px) {
  .directory-filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container (max-width: 420px) {
  .directory-filters {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
