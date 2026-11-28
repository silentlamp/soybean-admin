<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { getDescriptor, getOperations } from '@/service/api/console';
import { getApp, getAppHealth } from '@/service/api/console-admin';
import { useConsoleQuery } from '@/hooks/common/console';
import MacpOperationPanel from '@/views/home/modules/macp-operation-panel.vue';
import AppAccessPanel from './app-access-panel.vue';
import AppEditor from './app-editor.vue';

const props = defineProps<{ appId: string; workspaceNames: Record<string, string> }>();
const emit = defineEmits<{ close: []; changed: [] }>();
const { data: app, loading, error, refresh } = useConsoleQuery(signal => getApp(props.appId, signal));
const tab = ref('overview');
const showOverviewCatalog = computed(() => tab.value === 'overview' && app.value?.enabled);
const descriptor = useConsoleQuery(signal =>
  showOverviewCatalog.value ? getDescriptor(props.appId, signal) : undefined
);
const catalog = useConsoleQuery(signal => (showOverviewCatalog.value ? getOperations(props.appId, signal) : undefined));
const operations = computed(() => catalog.data.value?.operations ?? []);
const editing = ref(false);
const checkEnabled = ref(false);
const {
  data: health,
  loading: healthLoading,
  error: healthError,
  refresh: refreshHealth
} = useConsoleQuery(signal =>
  checkEnabled.value && app.value?.enabled ? getAppHealth(props.appId, signal) : undefined
);

watch(app, value => {
  if (value && !value.canManage && tab.value === 'access') tab.value = 'overview';
});

function checkHealth() {
  if (checkEnabled.value) refreshHealth();
  else checkEnabled.value = true;
}

function updated() {
  checkEnabled.value = false;
  refresh();
  emit('changed');
}

function deleted() {
  emit('changed');
  emit('close');
}
</script>

<template>
  <NCard v-if="loading || error" :bordered="false" class="card-wrapper">
    <NAlert v-if="error" type="error" role="alert">
      {{ error }}
      <NButton text @click="emit('close')">Back to applications</NButton>
    </NAlert>
    <NSkeleton v-else height="76px" :sharp="false" />
  </NCard>
  <section v-else-if="app" class="grid gap-16px">
    <NCard :bordered="false" class="card-wrapper">
      <div class="flex flex-wrap items-center justify-between gap-12px">
        <div class="min-w-0">
          <NButton text type="primary" @click="emit('close')">
            <template #icon><SvgIcon icon="mdi:arrow-left" /></template>
            Back to applications
          </NButton>
          <div class="mt-8px flex flex-wrap items-center gap-10px">
            <h2 class="m-0 text-24px font-semibold">{{ app.name }}</h2>
            <NTag v-if="workspaceNames[app.workspaceId]" round size="small" :bordered="false" type="info">
              {{ workspaceNames[app.workspaceId] }}
            </NTag>
            <NTag round size="small" :bordered="false" :type="app.enabled ? 'success' : 'default'">
              {{ app.enabled ? 'Enabled' : 'Disabled' }}
            </NTag>
            <NTag round size="small" :bordered="false" :type="app.access === 'write' ? 'warning' : 'info'">
              {{ app.access === 'write' ? 'Read + write' : 'Read only' }}
            </NTag>
          </div>
        </div>
        <NSpace>
          <NButton
            v-if="app.canManage"
            secondary
            :disabled="!app.enabled"
            :loading="healthLoading"
            @click="checkHealth"
          >
            Check health
          </NButton>
          <NButton v-if="app.canManage" type="primary" secondary @click="editing = true">App settings</NButton>
        </NSpace>
      </div>
      <NAlert v-if="health || healthError" :type="health?.ok ? 'success' : 'warning'" class="mt-12px" role="status">
        {{
          healthError ||
          (health?.ok ? 'Application backend is reachable.' : `Application backend returned HTTP ${health?.status}.`)
        }}
      </NAlert>
      <NTabs v-model:value="tab" type="line" class="mt-12px" aria-label="Application sections">
        <NTab name="overview" tab="Overview" />
        <NTab name="operations" tab="MACP operations" />
        <NTab v-if="app.canManage" name="access" tab="Access grants" />
        <NTab name="details" tab="Details" />
      </NTabs>
    </NCard>
    <div v-if="tab === 'overview'" class="app-overview">
      <NCard title="Connectivity" size="small" :bordered="false" class="card-wrapper">
        <template #header-extra>
          <NTag v-if="descriptor.data.value" size="small" type="info">
            MACP {{ descriptor.data.value.protocolVersion }}
          </NTag>
        </template>
        <NAlert
          v-if="app.enabled && (catalog.error.value || descriptor.error.value)"
          type="warning"
          role="alert"
          class="mb-12px"
        >
          {{ catalog.error.value || descriptor.error.value }}
          <NButton
            text
            @click="
              descriptor.refresh();
              catalog.refresh();
            "
          >
            Retry
          </NButton>
        </NAlert>
        <NDescriptions label-placement="top" :column="1">
          <NDescriptionsItem label="Published name">{{ descriptor.data.value?.name || app.name }}</NDescriptionsItem>
          <NDescriptionsItem label="App version">{{ descriptor.data.value?.version || '—' }}</NDescriptionsItem>
          <NDescriptionsItem v-if="app.canManage" label="Backend URL">
            {{ app.backendBaseUrl || '—' }}
          </NDescriptionsItem>
        </NDescriptions>
      </NCard>
      <NCard title="Available operations" size="small" :bordered="false" class="card-wrapper">
        <template #header-extra>
          <NButton text type="primary" :disabled="!app.enabled" @click="tab = 'operations'">Open operations</NButton>
        </template>
        <NSpin :show="catalog.loading.value || descriptor.loading.value">
          <div v-if="operations.length" class="flex flex-wrap gap-8px">
            <NTag
              v-for="operation in operations.slice(0, 6)"
              :key="operation.id"
              round
              size="small"
              :type="operation.requiredAccess === 'write' ? 'warning' : 'info'"
            >
              {{ operation.name }}
            </NTag>
            <NText v-if="operations.length > 6" depth="3">+{{ operations.length - 6 }} more</NText>
          </div>
          <NEmpty v-else :description="app.enabled ? 'No operations available' : 'This application is disabled'" />
        </NSpin>
      </NCard>
    </div>
    <MacpOperationPanel
      v-else-if="tab === 'operations' && app.enabled"
      :key="app.id"
      :app="app"
      embedded
      @close="emit('close')"
    />
    <NCard v-else-if="tab === 'operations'" :bordered="false" class="card-wrapper">
      <NEmpty description="Enable this application to load its MACP operations." />
    </NCard>
    <AppAccessPanel v-else-if="tab === 'access' && app.canManage" :app="app" />
    <NCard v-else title="Application details" :bordered="false" class="card-wrapper">
      <NDescriptions label-placement="left" :column="1">
        <NDescriptionsItem label="ID">{{ app.id }}</NDescriptionsItem>
        <NDescriptionsItem label="Slug">{{ app.slug }}</NDescriptionsItem>
        <NDescriptionsItem v-if="app.canManage" label="Backend URL">{{ app.backendBaseUrl }}</NDescriptionsItem>
        <NDescriptionsItem v-if="app.canManage" label="Auth base path">{{ app.authBasePath || '—' }}</NDescriptionsItem>
      </NDescriptions>
    </NCard>
    <AppEditor
      v-if="app.canManage"
      v-model:show="editing"
      :app="app"
      :workspace-id="app.workspaceId"
      @saved="updated"
      @deleted="deleted"
    />
  </section>
</template>

<style scoped>
.app-overview {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
}
@container (max-width: 700px) {
  .app-overview {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
