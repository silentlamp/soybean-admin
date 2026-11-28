<script setup lang="ts">
import { computed, h, reactive, ref, watch } from 'vue';
import { NButton, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { createWorkspace, listApps, listWorkspaces, registerApp } from '@/service/api/console';
import type { ManagedApp, Workspace } from '@/service/api/console';
import { useAuthStore } from '@/store/modules/auth';
import MacpOperationPanel from './modules/macp-operation-panel.vue';
import OperatorPassword from './modules/operator-password.vue';

const auth = useAuthStore();
const pageSize = 20;
const workspaces = ref<Workspace[]>([]);
const workspaceId = ref<string | null>(null);
const workspacePage = ref(1);
const workspaceTotal = ref(0);
const workspacesLoading = ref(false);
const workspaceError = ref('');
const apps = ref<ManagedApp[]>([]);
const selectedApp = ref<ManagedApp>();
const appPage = ref(1);
const appTotal = ref(0);
const appsLoading = ref(false);
const appError = ref('');
const workspaceRevision = ref(0);
const appRevision = ref(0);
const drawer = ref<'workspace' | 'app'>();
const drawerOpen = ref(false);
const saving = ref(false);
const formError = ref('');
const form = reactive({ name: '', slug: '', backendBaseUrl: '' });

const currentWorkspace = computed(() => workspaces.value.find(item => item.id === workspaceId.value));
const workspaceOptions = computed(() => workspaces.value.map(item => ({ value: item.id, label: item.name })));
const appPagination = computed(() => ({ page: appPage.value, pageSize, itemCount: appTotal.value }));
const appColumns: DataTableColumns<ManagedApp> = [
  { title: 'Application', key: 'name' },
  { title: 'Slug', key: 'slug' },
  {
    title: 'Status',
    key: 'enabled',
    render: row =>
      h(NTag, { type: row.enabled ? 'success' : 'default', size: 'small' }, () =>
        row.enabled ? 'Enabled' : 'Disabled'
      )
  },
  { title: 'Access', key: 'access' },
  {
    title: 'MACP',
    key: 'actions',
    render: row =>
      h(
        NButton,
        {
          size: 'small',
          disabled: !row.enabled,
          onClick: () => {
            selectedApp.value = row;
          }
        },
        () => 'Open operations'
      )
  }
];

watch(
  [workspacePage, workspaceRevision, () => auth.userInfo.passwordChangeRequired],
  async ([page, , locked], _, onCleanup) => {
    if (locked) return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    workspacesLoading.value = true;
    workspaceError.value = '';
    const { data, error } = await listWorkspaces(page, pageSize, controller.signal);
    if (controller.signal.aborted) return;
    workspacesLoading.value = false;
    if (error) {
      workspaces.value = [];
      workspaceId.value = null;
      workspaceError.value = error.message;
      return;
    }
    workspaces.value = data.content ?? [];
    workspaceTotal.value = data.totalElements;
    if (!workspaces.value.some(item => item.id === workspaceId.value)) {
      workspaceId.value = workspaces.value[0]?.id ?? null;
    }
  },
  { immediate: true }
);

watch(
  workspaceId,
  () => {
    appPage.value = 1;
    selectedApp.value = undefined;
    apps.value = [];
    appTotal.value = 0;
    drawerOpen.value = false;
  },
  { flush: 'sync' }
);

watch(
  [workspaceId, appPage, appRevision],
  async ([id, page], _, onCleanup) => {
    if (!id) return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    appsLoading.value = true;
    appError.value = '';
    const { data, error } = await listApps(id, page, pageSize, controller.signal);
    if (controller.signal.aborted) return;
    appsLoading.value = false;
    if (error) {
      apps.value = [];
      appError.value = error.message;
      return;
    }
    apps.value = data.content ?? [];
    appTotal.value = data.totalElements;
  },
  { immediate: true }
);

function openDrawer(kind: 'workspace' | 'app') {
  drawer.value = kind;
  Object.assign(form, { name: '', slug: '', backendBaseUrl: '' });
  formError.value = '';
  drawerOpen.value = true;
}

async function save() {
  const name = form.name.trim();
  const slug = form.slug.trim();
  if (saving.value || !name || !slug) return;
  const isWorkspace = drawer.value === 'workspace';
  const id = workspaceId.value;
  if (!isWorkspace && !id) return;
  const backendBaseUrl = form.backendBaseUrl.trim();
  saving.value = true;
  formError.value = '';
  const result = isWorkspace
    ? await createWorkspace({ name, slug })
    : await registerApp(id!, { name, slug, backendBaseUrl });
  saving.value = false;
  if (result.error) {
    formError.value = result.error.message;
    return;
  }
  drawerOpen.value = false;
  if (isWorkspace) {
    workspacePage.value = 1;
    workspaceId.value = result.data.id;
    workspaceRevision.value += 1;
  } else {
    appPage.value = 1;
    appRevision.value += 1;
  }
  window.$message?.success(isWorkspace ? 'Workspace created.' : 'Application registered.');
}
</script>

<template>
  <OperatorPassword v-if="auth.userInfo.passwordChangeRequired" />
  <NSpace v-else vertical :size="16">
    <NCard :bordered="false" class="card-wrapper">
      <div class="flex flex-wrap items-start justify-between gap-12px">
        <div>
          <h1 class="m-0 text-24px font-semibold">Applications</h1>
          <NText depth="3">Manage apps and run the operations they publish through MACP.</NText>
        </div>
        <NButton v-if="auth.userInfo.canManagePlatform" secondary type="primary" @click="openDrawer('workspace')">
          Create workspace
        </NButton>
      </div>
    </NCard>

    <NCard title="Workspace" :bordered="false" class="card-wrapper">
      <NAlert v-if="workspaceError" type="error" role="alert" class="mb-12px">{{ workspaceError }}</NAlert>
      <NSpace align="center" :size="12">
        <NSelect
          v-model:value="workspaceId"
          :options="workspaceOptions"
          :loading="workspacesLoading"
          placeholder="Select a workspace"
          aria-label="Workspace"
          class="w-280px max-w-full"
        />
        <NPagination
          v-if="workspaceTotal > pageSize"
          v-model:page="workspacePage"
          :page-size="pageSize"
          :item-count="workspaceTotal"
        />
        <NButton secondary :loading="workspacesLoading" @click="workspaceRevision += 1">Refresh</NButton>
      </NSpace>
      <NText v-if="currentWorkspace?.description" depth="3" class="mt-12px block">
        {{ currentWorkspace.description }}
      </NText>
      <NEmpty
        v-else-if="!workspaceId && !workspacesLoading && !workspaceError"
        description="No workspaces available"
        class="mt-16px"
      />
    </NCard>

    <NCard v-if="currentWorkspace" title="Registered applications" :bordered="false" class="card-wrapper">
      <template #header-extra>
        <NSpace>
          <NButton secondary :loading="appsLoading" @click="appRevision += 1">Refresh</NButton>
          <NButton v-if="currentWorkspace.canManage" type="primary" @click="openDrawer('app')">Register app</NButton>
        </NSpace>
      </template>
      <NAlert v-if="appError" type="error" role="alert" class="mb-12px">{{ appError }}</NAlert>
      <NDataTable
        remote
        :columns="appColumns"
        :data="apps"
        :loading="appsLoading"
        :pagination="appPagination"
        :row-key="row => row.id"
        :scroll-x="580"
        @update:page="appPage = $event"
      >
        <template #empty><NEmpty description="No applications available in this workspace" /></template>
      </NDataTable>
    </NCard>

    <MacpOperationPanel v-if="selectedApp" :key="selectedApp.id" :app="selectedApp" @close="selectedApp = undefined" />

    <NDrawer v-model:show="drawerOpen" :width="420" style="max-width: 100vw" :mask-closable="!saving">
      <NDrawerContent :title="drawer === 'workspace' ? 'Create workspace' : 'Register application'" closable>
        <NForm :model="form" @submit.prevent="save">
          <NAlert v-if="formError" type="error" class="mb-12px" role="alert">{{ formError }}</NAlert>
          <NFormItem label="Name"><NInput v-model:value="form.name" :input-props="{ required: true }" /></NFormItem>
          <NFormItem label="Slug" feedback="Use lowercase letters, digits, and hyphens.">
            <NInput v-model:value="form.slug" :input-props="{ required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*' }" />
          </NFormItem>
          <NFormItem v-if="drawer === 'app'" label="Backend base URL">
            <NInput
              v-model:value="form.backendBaseUrl"
              placeholder="https://api.example.com"
              :input-props="{ required: true, type: 'url' }"
            />
          </NFormItem>
          <NButton type="primary" attr-type="submit" :loading="saving">
            {{ drawer === 'workspace' ? 'Create workspace' : 'Register app' }}
          </NButton>
        </NForm>
      </NDrawerContent>
    </NDrawer>
  </NSpace>
</template>
