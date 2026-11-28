<script setup lang="ts">
import { ref, watch } from 'vue';
import { getApp, getAppHealth } from '@/service/api/console-admin';
import { useConsoleQuery } from '@/hooks/common/console';
import MacpOperationPanel from '@/views/home/modules/macp-operation-panel.vue';
import AppAccessPanel from './app-access-panel.vue';
import AppEditor from './app-editor.vue';

const props = defineProps<{ appId: string }>();
const emit = defineEmits<{ close: []; changed: [] }>();
const { data: app, loading, error, refresh } = useConsoleQuery(signal => getApp(props.appId, signal));
const tab = ref('operations');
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
  if (value && !value.canManage && tab.value === 'access') tab.value = 'operations';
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
        <NTab name="operations" tab="MACP operations" />
        <NTab v-if="app.canManage" name="access" tab="Access grants" />
        <NTab name="details" tab="Details" />
      </NTabs>
    </NCard>
    <MacpOperationPanel
      v-if="tab === 'operations' && app.enabled"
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
