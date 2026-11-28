<script setup lang="ts">
import { computed, h, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { NButton, NSpace, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { createWorkspace } from '@/service/api/console';
import type { Workspace } from '@/service/api/console';
import { deleteWorkspace, updateWorkspace } from '@/service/api/console-admin';
import { useAuthStore } from '@/store/modules/auth';
import { useWorkspaceScope } from '@/hooks/common/console';
import ConsoleConfirm from '@/components/console/console-confirm.vue';
import ConsolePage from '@/components/console/console-page.vue';
import WorkspaceTeam from './modules/workspace-team.vue';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const { workspaces, selected, select, loading, error, refresh } = useWorkspaceScope('all');
const form = reactive({ name: '', slug: '', description: '' });
const open = ref(false);
const editing = ref<Workspace>();
const target = ref<Workspace>();
const removeOpen = ref(false);
const saveError = ref('');
const saving = ref(false);

const keyword = ref('');
const filtered = computed(() => {
  const search = keyword.value.trim().toLowerCase();
  return workspaces.value.filter(row =>
    `${row.name} ${row.slug} ${row.description ?? ''}`.toLowerCase().includes(search)
  );
});
const columns: DataTableColumns<Workspace> = [
  {
    title: 'Workspace',
    key: 'name',
    minWidth: 210,
    render: row =>
      h('div', [
        h(
          NButton,
          { text: true, type: 'primary', class: 'font-semibold', onClick: () => select(row.id) },
          () => row.name
        ),
        h('div', { class: 'text-12px opacity-65' }, row.slug)
      ])
  },
  {
    title: 'Your role',
    key: 'role',
    width: 146,
    render: row =>
      h(NTag, { size: 'small', round: true, bordered: false, type: row.role === '1' ? 'info' : 'default' }, () =>
        row.role === '1' ? 'Workspace lead' : 'Member'
      )
  },
  { title: 'Apps', key: 'appCount', width: 95, render: row => row.appCount ?? '—' },
  { title: 'Members', key: 'memberCount', width: 95, render: row => row.memberCount ?? '—' },
  {
    title: 'Actions',
    key: 'actions',
    width: 188,
    render: row =>
      h(NSpace, { size: 4, wrap: false }, () => [
        h(NButton, { size: 'small', secondary: true, onClick: () => select(row.id) }, () =>
          row.canManage ? 'Manage team' : 'Overview'
        ),
        h(NButton, { size: 'small', quaternary: true, onClick: () => showApps(row.id) }, () => 'View apps')
      ])
  }
];

function showApps(id: string) {
  void router.push({ name: 'applications', query: { workspace: id } });
}

function openEditor(row?: Workspace) {
  editing.value = row;
  Object.assign(form, { name: row?.name ?? '', slug: row?.slug ?? '', description: row?.description ?? '' });
  saveError.value = '';
  open.value = true;
}

async function save() {
  if (saving.value) return;
  const payload = { name: form.name.trim(), slug: form.slug.trim(), description: form.description.trim() };
  if (!payload.name || !payload.slug) return;
  saving.value = true;
  saveError.value = '';
  const result = editing.value ? await updateWorkspace(editing.value.id, payload) : await createWorkspace(payload);
  saving.value = false;
  if (result.error) {
    saveError.value = result.error.message;
    return;
  }
  open.value = false;
  select(result.data.id);
  refresh();
}

function removed() {
  void router.replace({ query: { ...route.query, workspace: undefined } });
  refresh();
}
</script>

<template>
  <ConsolePage
    title="Workspaces"
    description="Organize applications and control who belongs to each team."
    icon="mdi:view-grid-outline"
  >
    <template #actions>
      <NButton secondary :loading="loading" @click="refresh">
        <template #icon><SvgIcon icon="mdi:refresh" /></template>
        Refresh
      </NButton>
      <NButton v-if="auth.userInfo.canManagePlatform" type="primary" @click="openEditor()">
        <template #icon><SvgIcon icon="mdi:plus" /></template>
        Create workspace
      </NButton>
    </template>
    <NAlert v-if="error" type="error" role="alert">{{ error }}</NAlert>
    <template v-if="!route.query.workspace">
      <NCard :bordered="false" size="small" class="card-wrapper">
        <NInput
          v-model:value="keyword"
          clearable
          placeholder="Search workspaces"
          :input-props="{ 'aria-label': 'Search workspaces' }"
          class="w-320px max-w-full"
        >
          <template #prefix><SvgIcon icon="mdi:magnify" /></template>
        </NInput>
      </NCard>
      <NCard :bordered="false" size="small" class="card-wrapper" :title="`${filtered.length} workspaces`">
        <NDataTable
          size="small"
          :columns="columns"
          :data="filtered"
          :loading="loading"
          :row-key="row => row.id"
          :scroll-x="735"
          :pagination="{ pageSize: 15 }"
        >
          <template #empty>
            <NEmpty :description="keyword ? 'No matching workspaces' : 'No workspaces available'" />
          </template>
        </NDataTable>
      </NCard>
    </template>
    <template v-else-if="selected">
      <div class="min-w-0 grid gap-16px">
        <NCard :bordered="false" class="card-wrapper">
          <div class="flex flex-wrap items-start justify-between gap-12px">
            <div>
              <NButton text type="primary" @click="select(null)">
                <template #icon><SvgIcon icon="mdi:arrow-left" /></template>
                Back to workspaces
              </NButton>
              <h2 class="m-0 mt-8px text-23px font-semibold">{{ selected.name }}</h2>
              <NText depth="3">{{ selected.description || selected.slug }}</NText>
            </div>
            <NSpace>
              <NButton secondary @click="showApps(selected.id)">View apps</NButton>
              <NButton v-if="auth.userInfo.canManagePlatform" secondary @click="openEditor(selected)">Settings</NButton>
            </NSpace>
          </div>
          <NDescriptions label-placement="top" :column="selected.canManage ? 3 : 1" class="mt-18px">
            <NDescriptionsItem label="Your workspace role">
              {{ selected.role === '1' ? 'Workspace lead' : 'Member' }}
            </NDescriptionsItem>
            <NDescriptionsItem v-if="selected.canManage" label="Team members">
              {{ selected.memberCount ?? '—' }}
            </NDescriptionsItem>
            <NDescriptionsItem v-if="selected.canManage" label="Applications">
              {{ selected.appCount ?? '—' }}
            </NDescriptionsItem>
          </NDescriptions>
        </NCard>
        <WorkspaceTeam v-if="selected.canManage" :key="selected.id" :workspace-id="selected.id" @changed="refresh" />
      </div>
    </template>
    <NCard v-else :bordered="false" class="card-wrapper">
      <NSkeleton v-if="loading" height="76px" />
      <NEmpty v-else description="Workspace unavailable">
        <template #extra><NButton secondary @click="select(null)">Back to workspaces</NButton></template>
      </NEmpty>
    </NCard>
    <NDrawer v-model:show="open" :width="460" style="max-width: 100vw" :mask-closable="!saving" :close-on-esc="!saving">
      <NDrawerContent :title="editing ? 'Workspace settings' : 'Create workspace'" :closable="!saving">
        <NForm @submit.prevent="save">
          <NAlert v-if="saveError" type="error" role="alert" class="mb-12px">{{ saveError }}</NAlert>
          <NFormItem label="Workspace name">
            <NInput v-model:value="form.name" :input-props="{ required: true, 'aria-label': 'Workspace name' }" />
          </NFormItem>
          <NFormItem label="Slug" feedback="Use lowercase letters, digits, and hyphens.">
            <NInput
              v-model:value="form.slug"
              :input-props="{ required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*', 'aria-label': 'Slug' }"
            />
          </NFormItem>
          <NFormItem label="Description">
            <NInput v-model:value="form.description" type="textarea" :input-props="{ 'aria-label': 'Description' }" />
          </NFormItem>
          <NSpace justify="space-between">
            <NButton type="primary" attr-type="submit" :loading="saving">
              {{ editing ? 'Save settings' : 'Create workspace' }}
            </NButton>
            <NButton
              v-if="editing"
              tertiary
              type="error"
              :disabled="saving"
              @click="
                target = editing;
                removeOpen = true;
              "
            >
              Delete workspace
            </NButton>
          </NSpace>
        </NForm>
      </NDrawerContent>
    </NDrawer>
    <ConsoleConfirm
      v-if="target"
      v-model:show="removeOpen"
      title="Delete workspace?"
      :message="`Delete ${target.name}, its applications, and its access assignments? This action cannot be undone.`"
      :action="() => deleteWorkspace(target!.id)"
      @completed="
        open = false;
        removed();
      "
    />
  </ConsolePage>
</template>
