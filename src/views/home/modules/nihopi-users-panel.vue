<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { DataTableColumns } from 'naive-ui';
import { invokeOperation } from '@/service/api/console';
import type { Page } from '@/service/api/console';
import { describeMacpError } from '@/service/api/macp-errors';

interface NihopiUser {
  id: string;
  displayName: string;
  createdAt: string;
}

interface NihopiUserPage extends Page<NihopiUser> {
  page: number;
  size: number;
}

const props = defineProps<{ appId: string; operationId: string }>();

const page = ref(1);
const pageSize = 20;
const total = ref(0);
const rows = ref<NihopiUser[]>([]);
const loading = ref(false);
const errors = ref<string[]>([]);
const revision = ref(0);
const pagination = computed(() => ({ page: page.value, pageSize, itemCount: total.value }));
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const columns: DataTableColumns<NihopiUser> = [
  { title: 'Display name', key: 'displayName', render: row => row.displayName || '—' },
  { title: 'User ID', key: 'id' },
  {
    title: 'Created',
    key: 'createdAt',
    render: row => {
      const date = new Date(row.createdAt);
      return Number.isNaN(date.getTime()) ? row.createdAt : dateFormat.format(date);
    }
  }
];

watch(
  [() => props.appId, () => props.operationId, page, revision],
  async ([appId, operationId, requestedPage], _, onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    loading.value = true;
    rows.value = [];
    errors.value = [];
    const { data, error } = await invokeOperation<NihopiUserPage>(
      appId,
      operationId,
      { query: { page: String(requestedPage), size: String(pageSize) } },
      controller.signal
    );
    if (controller.signal.aborted) return;
    loading.value = false;
    if (error) {
      errors.value = describeMacpError(error);
      return;
    }
    rows.value = data.content ?? [];
    total.value = data.totalElements;
  },
  { immediate: true }
);
</script>

<template>
  <NCard title="Nihopi users" size="small">
    <template #header-extra>
      <NButton size="small" secondary :loading="loading" @click="revision += 1">Refresh users</NButton>
    </template>
    <NAlert v-if="errors.length" type="error" role="alert" class="mb-12px">
      <div v-for="(message, index) in errors" :key="index">{{ message }}</div>
    </NAlert>
    <NDataTable
      remote
      :columns="columns"
      :data="rows"
      :row-key="row => row.id"
      :loading="loading"
      :pagination="pagination"
      :scroll-x="680"
      @update:page="page = $event"
    >
      <template #empty>
        <NEmpty :description="errors.length ? 'Could not load users' : 'No users on this page'" />
      </template>
    </NDataTable>
  </NCard>
</template>
