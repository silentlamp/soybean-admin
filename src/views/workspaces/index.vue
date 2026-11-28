<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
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
const { workspaces, selected, select, loading, error, refresh } = useWorkspaceScope();
const form = reactive({ name: '', slug: '', description: '' });
const open = ref(false);
const editing = ref<Workspace>();
const target = ref<Workspace>();
const removeOpen = ref(false);
const saveError = ref('');
const saving = ref(false);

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
    <div class="workspace-grid">
      <NCard :bordered="false" class="card-wrapper" title="Directory">
        <NSpin :show="loading">
          <nav v-if="workspaces.length" aria-label="Workspace directory" class="grid gap-8px">
            <button
              v-for="item in workspaces"
              :key="item.id"
              class="workspace-choice"
              type="button"
              :aria-current="selected?.id === item.id ? 'true' : undefined"
              @click="select(item.id)"
            >
              <span class="workspace-mark"><SvgIcon icon="mdi:folder-outline" aria-hidden="true" /></span>
              <span class="min-w-0 flex-1">
                <strong class="block truncate">{{ item.name }}</strong>
                <NText depth="3" class="block truncate text-12px">{{ item.slug }}</NText>
              </span>
              <SvgIcon icon="mdi:chevron-right" aria-hidden="true" />
            </button>
          </nav>
          <NEmpty v-else description="No workspaces available" />
        </NSpin>
      </NCard>
      <div v-if="selected" class="min-w-0 grid gap-16px">
        <NCard :bordered="false" class="card-wrapper">
          <div class="flex flex-wrap items-start justify-between gap-12px">
            <div>
              <h2 class="m-0 text-23px font-semibold">{{ selected.name }}</h2>
              <NText depth="3">{{ selected.description || selected.slug }}</NText>
            </div>
            <NSpace>
              <NButton secondary @click="router.push({ name: 'applications', query: { workspace: selected.id } })">
                View apps
              </NButton>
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
      <NCard v-else-if="workspaces.length" :bordered="false" class="card-wrapper">
        <NEmpty description="Select an available workspace" />
      </NCard>
    </div>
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

<style scoped>
.workspace-grid {
  display: grid;
  gap: 16px;
  align-items: start;
  grid-template-columns: minmax(185px, 270px) minmax(0, 1fr);
}
.workspace-choice {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px;
  border-radius: 9px;
  border: 1px solid transparent;
  text-align: left;
}
.workspace-choice:hover,
.workspace-choice[aria-current='true'] {
  background: color-mix(in srgb, rgb(var(--primary-color, 100 108 255)) 9%, transparent);
  border-color: color-mix(in srgb, rgb(var(--primary-color, 100 108 255)) 18%, transparent);
}
.workspace-mark {
  display: grid;
  place-items: center;
  flex: 0 0 33px;
  height: 33px;
  border-radius: 7px;
  color: rgb(var(--primary-color, 100 108 255));
  background: color-mix(in srgb, rgb(var(--primary-color, 100 108 255)) 12%, transparent);
  font-size: 19px;
}
@media (max-width: 820px) {
  .workspace-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
