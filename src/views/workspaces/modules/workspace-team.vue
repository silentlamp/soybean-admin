<script setup lang="ts">
import { computed, h, ref, watch } from 'vue';
import { NButton, NSpace, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { deleteMember, listMembers, saveMember, searchMemberCandidates } from '@/service/api/console-admin';
import type { Member, Role } from '@/service/api/console-admin';
import { useAuthStore } from '@/store/modules/auth';
import { useConsoleQuery } from '@/hooks/common/console';
import ConsoleConfirm from '@/components/console/console-confirm.vue';
import { formatConsoleDate, identityName, workspaceRoles } from '@/components/console/labels';

const props = defineProps<{ workspaceId: string }>();
const emit = defineEmits<{ changed: [] }>();
const auth = useAuthStore();
const page = ref(1);
const size = 15;
const { data, error, loading, refresh } = useConsoleQuery(signal =>
  listMembers(props.workspaceId, page.value, size, signal)
);
const open = ref(false);
const saving = ref(false);
const saveError = ref('');
const editing = ref<Member>();
const target = ref<Member>();
const removeOpen = ref(false);
const userId = ref<string | null>(null);
const role = ref<Role>('2');
const term = ref('');
const search = ref('');

watch(term, (value, _, onCleanup) => {
  search.value = '';
  const job = setTimeout(() => {
    search.value = value.trim();
  }, 220);
  onCleanup(() => clearTimeout(job));
});

const {
  data: candidates,
  loading: searching,
  error: searchError
} = useConsoleQuery(signal =>
  open.value && !editing.value && search.value.length >= 3
    ? searchMemberCandidates(props.workspaceId, search.value, signal)
    : undefined
);
const candidateOptions = computed(() =>
  (candidates.value?.content ?? []).map(item => ({ label: item.email, value: item.id }))
);

function canEdit(member: Member) {
  return auth.userInfo.canManagePlatform || member.userId !== auth.userInfo.userId;
}

function openEditor(member?: Member) {
  editing.value = member;
  userId.value = member?.userId ?? null;
  role.value = member?.role ?? '2';
  term.value = '';
  saveError.value = '';
  open.value = true;
}

function changed() {
  const rows = data.value?.content ?? [];
  if (rows.length === 1 && removeOpen.value && page.value > 1) page.value -= 1;
  refresh();
  emit('changed');
}

async function save() {
  if (!userId.value || saving.value) return;
  saving.value = true;
  saveError.value = '';
  const result = await saveMember(props.workspaceId, userId.value, role.value);
  saving.value = false;
  if (result.error) {
    saveError.value = result.error.message;
    return;
  }
  open.value = false;
  changed();
}

const columns: DataTableColumns<Member> = [
  {
    title: 'Operator',
    key: 'email',
    minWidth: 200,
    render: row => {
      const name = identityName(row);
      return h('div', [h('div', { class: 'font-medium' }, name), name !== row.email ? h('small', row.email) : null]);
    }
  },
  {
    title: 'Workspace role',
    key: 'role',
    width: 150,
    render: row =>
      h(NTag, { size: 'small', round: true, bordered: false, type: row.role === '1' ? 'primary' : 'default' }, () =>
        row.role === '1' ? 'Workspace lead' : 'Member'
      )
  },
  { title: 'App grants', key: 'appCount', width: 105 },
  { title: 'Joined', key: 'joinedAt', width: 170, render: row => formatConsoleDate(row.joinedAt) },
  {
    title: 'Actions',
    key: 'actions',
    width: 170,
    render: row =>
      canEdit(row)
        ? h(NSpace, { size: 4, wrap: false }, () => [
            h(NButton, { size: 'small', tertiary: true, onClick: () => openEditor(row) }, () => 'Change role'),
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
              () => 'Remove'
            )
          ])
        : '—'
  }
];
</script>

<template>
  <NCard title="Team members" :bordered="false" class="card-wrapper">
    <template #header-extra>
      <NButton type="primary" @click="openEditor()">
        <template #icon><SvgIcon icon="mdi:account-plus-outline" /></template>
        Add member
      </NButton>
    </template>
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
      :scroll-x="805"
      :pagination="{ page, pageSize: size, itemCount: data?.totalElements ?? 0 }"
      @update:page="page = $event"
    >
      <template #empty><NEmpty description="No team members" /></template>
    </NDataTable>
    <NDrawer v-model:show="open" :width="440" style="max-width: 100vw" :mask-closable="!saving" :close-on-esc="!saving">
      <NDrawerContent :title="editing ? 'Change workspace role' : 'Add team member'" :closable="!saving">
        <NForm @submit.prevent="save">
          <NAlert v-if="saveError || searchError" type="error" role="alert" class="mb-12px">
            {{ saveError || searchError }}
          </NAlert>
          <NFormItem label="Operator">
            <NText v-if="editing">{{ editing.email }}</NText>
            <NSelect
              v-else
              v-model:value="userId"
              filterable
              remote
              :loading="searching"
              :options="candidateOptions"
              placeholder="Search operator email"
              aria-label="Operator"
              @search="term = $event"
            >
              <template #empty>
                {{ term.trim().length < 3 ? 'Enter at least 3 characters' : 'No available operators match' }}
              </template>
            </NSelect>
          </NFormItem>
          <NFormItem label="Workspace role">
            <NSelect v-model:value="role" :options="workspaceRoles" aria-label="Workspace role" />
          </NFormItem>
          <NText depth="3" class="mb-16px block">
            {{
              role === '1'
                ? 'Leads manage the team, apps, and app grants.'
                : 'Members can open apps when assigned an app grant.'
            }}
          </NText>
          <NButton type="primary" attr-type="submit" :disabled="!userId" :loading="saving">
            {{ editing ? 'Save role' : 'Add member' }}
          </NButton>
        </NForm>
      </NDrawerContent>
    </NDrawer>
    <ConsoleConfirm
      v-if="target"
      v-model:show="removeOpen"
      title="Remove team member?"
      :message="`Remove ${target.email} from this workspace? Their workspace app grants will be removed.`"
      :action="() => deleteMember(workspaceId, target!.userId)"
      @completed="changed"
    />
  </NCard>
</template>
