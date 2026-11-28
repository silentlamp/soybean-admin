<script setup lang="ts">
import { computed, h, reactive, ref } from 'vue';
import { NButton, NSpace, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { validateOperatorPassword } from '@/utils/operator-password';
import {
  createOperator,
  deleteOperator,
  listOperators,
  resetOperatorPassword,
  updateOperator,
  updateOperatorRole
} from '@/service/api/console-admin';
import type { Operator, Role } from '@/service/api/console-admin';
import { useAuthStore } from '@/store/modules/auth';
import { useConsoleQuery } from '@/hooks/common/console';
import ConsoleConfirm from '@/components/console/console-confirm.vue';
import ConsolePage from '@/components/console/console-page.vue';
import { formatConsoleDate, identityName, platformRoles } from '@/components/console/labels';

const auth = useAuthStore();
const page = ref(1);
const size = 15;
const searchDraft = reactive({ search: '', role: null as Role | null, status: null as string | null });
const filters = ref({ search: '', role: '', status: '' });
const { data, loading, error, refresh } = useConsoleQuery(signal =>
  auth.userInfo.canManagePlatform ? listOperators({ page: page.value, size, ...filters.value }, signal) : undefined
);
const statistics = computed(() => [
  {
    label: 'Total operators',
    value: data.value?.summary.total,
    icon: 'mdi:account-group-outline',
    tone: 'text-primary'
  },
  {
    label: 'Platform admins',
    value: data.value?.summary.admins,
    icon: 'mdi:shield-account-outline',
    tone: 'text-info'
  },
  { label: 'Enabled', value: data.value?.summary.enabled, icon: 'mdi:account-check-outline', tone: 'text-success' },
  { label: 'Disabled', value: data.value?.summary.disabled, icon: 'mdi:account-off-outline', tone: 'text-warning' }
]);
type EditorMode = 'create' | 'profile' | 'role' | 'password';
const drawer = ref<EditorMode>('create');
const open = ref(false);
const saving = ref(false);
const saveError = ref('');
const target = ref<Operator>();
const removeTarget = ref<Operator>();
const removeOpen = ref(false);
const form = reactive({
  email: '',
  firstName: '',
  lastName: '',
  role: '2' as Role,
  enabled: true,
  emailVerified: false,
  password: '',
  temporary: true
});
const titles: Record<EditorMode, string> = {
  create: 'Add operator',
  profile: 'Edit operator profile',
  role: 'Change platform role',
  password: 'Reset operator password'
};
const isOwnAccount = computed(() => target.value?.id === auth.userInfo.userId);
const filterStatuses = [
  { label: 'Enabled', value: 'enabled' },
  { label: 'Disabled', value: 'disabled' }
];

function search() {
  page.value = 1;
  filters.value = { search: searchDraft.search.trim(), role: searchDraft.role ?? '', status: searchDraft.status ?? '' };
}

function openEditor(mode: EditorMode, row?: Operator) {
  drawer.value = mode;
  target.value = row;
  Object.assign(form, {
    email: row?.email ?? '',
    firstName: row?.firstName ?? '',
    lastName: row?.lastName ?? '',
    role: row?.platformRole ?? '2',
    enabled: row?.enabled ?? true,
    emailVerified: row?.emailVerified ?? false,
    password: '',
    temporary: true
  });
  saveError.value = '';
  open.value = true;
}

function saveAction() {
  const profile = {
    email: form.email.trim(),
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    emailVerified: form.emailVerified
  };
  if (drawer.value === 'create')
    return createOperator({ ...profile, platformRole: form.role, password: form.password, temporary: form.temporary });
  const id = target.value!.id;
  if (drawer.value === 'role') return updateOperatorRole(id, form.role);
  if (drawer.value === 'password') return resetOperatorPassword(id, form.password, form.temporary);
  return updateOperator(id, { ...profile, enabled: form.enabled });
}

async function save() {
  if (saving.value) return;
  saveError.value =
    drawer.value === 'create' || drawer.value === 'password'
      ? validateOperatorPassword(form.password, 'new-password')
      : '';
  if (saveError.value) return;
  saving.value = true;
  const result = await saveAction();
  saving.value = false;
  if (result.error) {
    saveError.value = result.error.message;
    return;
  }
  form.password = '';
  open.value = false;
  refresh();
  window.$message?.success('Operator updated.');
}

function removed() {
  if (data.value?.content?.length === 1 && page.value > 1) page.value -= 1;
  refresh();
}

const columns: DataTableColumns<Operator> = [
  {
    title: 'Operator',
    key: 'email',
    minWidth: 210,
    ellipsis: { tooltip: true },
    render: row => {
      const name = identityName(row);
      return h('div', [h('div', { class: 'font-medium' }, name), name !== row.email ? h('small', row.email) : null]);
    }
  },
  {
    title: 'Platform role',
    key: 'platformRole',
    width: 135,
    render: row =>
      h(
        NTag,
        { size: 'small', round: true, bordered: false, type: row.platformRole === '1' ? 'primary' : 'default' },
        () => (row.platformRole === '1' ? 'Platform admin' : 'Operator')
      )
  },
  {
    title: 'Status',
    key: 'enabled',
    width: 95,
    render: row =>
      h(NTag, { size: 'small', round: true, bordered: false, type: row.enabled ? 'success' : 'default' }, () =>
        row.enabled ? 'Enabled' : 'Disabled'
      )
  },
  { title: 'Workspaces', key: 'workspaceCount', width: 104 },
  { title: 'Last seen', key: 'lastSeenAt', width: 169, render: row => formatConsoleDate(row.lastSeenAt) },
  {
    title: 'Actions',
    key: 'actions',
    width: 262,
    render: row => {
      const actions = [
        h(NButton, { size: 'small', tertiary: true, onClick: () => openEditor('profile', row) }, () => 'Edit')
      ];
      if (row.id !== auth.userInfo.userId) {
        actions.push(
          h(NButton, { size: 'small', quaternary: true, onClick: () => openEditor('role', row) }, () => 'Role'),
          h(
            NButton,
            { size: 'small', quaternary: true, onClick: () => openEditor('password', row) },
            () => 'Reset password'
          ),
          h(
            NButton,
            {
              size: 'small',
              quaternary: true,
              type: 'error',
              onClick: () => {
                removeTarget.value = row;
                removeOpen.value = true;
              }
            },
            () => 'Remove'
          )
        );
      }
      return h(NSpace, { size: 4, wrap: false }, () => actions);
    }
  }
];
</script>

<template>
  <ConsolePage
    title="Operators"
    description="Manage console accounts and platform-level roles."
    icon="mdi:account-group-outline"
  >
    <template #actions>
      <NButton secondary :loading="loading" @click="refresh">
        <template #icon><SvgIcon icon="mdi:refresh" /></template>
        Refresh
      </NButton>
      <NButton type="primary" @click="openEditor('create')">
        <template #icon><SvgIcon icon="mdi:account-plus-outline" /></template>
        Add operator
      </NButton>
    </template>
    <NGrid :cols="4" responsive="screen" item-responsive :x-gap="16" :y-gap="12">
      <NGi v-for="stat in statistics" :key="stat.label" span="2 l:1">
        <NCard :bordered="false" size="small" class="card-wrapper">
          <div class="flex items-center justify-between gap-8px">
            <NStatistic :label="stat.label" :value="stat.value ?? '—'" />
            <SvgIcon :icon="stat.icon" :class="stat.tone" class="shrink-0 text-26px" aria-hidden="true" />
          </div>
        </NCard>
      </NGi>
    </NGrid>
    <NCard title="Operator directory" :bordered="false" class="card-wrapper">
      <form class="mb-16px flex flex-wrap items-center gap-8px" @submit.prevent="search">
        <NInput
          v-model:value="searchDraft.search"
          clearable
          placeholder="Search email or operator ID"
          aria-label="Operator search"
          class="w-255px max-w-full"
        >
          <template #prefix><SvgIcon icon="mdi:magnify" /></template>
        </NInput>
        <NSelect
          v-model:value="searchDraft.role"
          clearable
          :options="platformRoles"
          placeholder="Platform role"
          aria-label="Filter by platform role"
          class="w-160px"
        />
        <NSelect
          v-model:value="searchDraft.status"
          clearable
          :options="filterStatuses"
          placeholder="Status"
          aria-label="Filter by status"
          class="w-125px"
        />
        <NButton attr-type="submit" secondary type="primary">Search</NButton>
      </form>
      <NAlert v-if="error" type="error" role="alert" class="mb-12px">{{ error }}</NAlert>
      <NDataTable
        remote
        :columns="columns"
        :data="data?.content ?? []"
        :loading="loading"
        :row-key="row => row.id"
        :scroll-x="975"
        :pagination="{ page, pageSize: size, itemCount: data?.totalElements ?? 0 }"
        @update:page="page = $event"
      >
        <template #empty><NEmpty description="No operators found" /></template>
      </NDataTable>
    </NCard>
    <NDrawer
      v-model:show="open"
      :width="470"
      style="max-width: 100vw"
      :mask-closable="!saving"
      :close-on-esc="!saving"
      @after-leave="form.password = ''"
    >
      <NDrawerContent :title="titles[drawer]" :closable="!saving">
        <NForm @submit.prevent="save">
          <NAlert v-if="saveError" type="error" role="alert" class="mb-12px">{{ saveError }}</NAlert>
          <template v-if="drawer === 'create' || drawer === 'profile'">
            <NFormItem label="Email">
              <NInput
                v-model:value="form.email"
                :input-props="{ type: 'email', required: true, 'aria-label': 'Email', autocomplete: 'off' }"
              />
            </NFormItem>
            <NFormItem label="First name">
              <NInput v-model:value="form.firstName" :input-props="{ 'aria-label': 'First name' }" />
            </NFormItem>
            <NFormItem label="Last name">
              <NInput v-model:value="form.lastName" :input-props="{ 'aria-label': 'Last name' }" />
            </NFormItem>
            <NFormItem label="Email verified">
              <NSwitch v-model:value="form.emailVerified" aria-label="Email verified" />
            </NFormItem>
            <NFormItem v-if="drawer === 'profile'" label="Account enabled">
              <NSwitch v-model:value="form.enabled" aria-label="Account enabled" :disabled="isOwnAccount" />
            </NFormItem>
          </template>
          <NText v-else class="mb-16px block">{{ target?.email }}</NText>
          <NFormItem v-if="drawer === 'create' || drawer === 'role'" label="Platform role">
            <NSelect v-model:value="form.role" :options="platformRoles" aria-label="Platform role" />
          </NFormItem>
          <NAlert v-if="(drawer === 'create' || drawer === 'role') && form.role === '1'" type="warning" class="mb-12px">
            This role can manage all workspaces, operators, and app access grants.
          </NAlert>
          <template v-if="drawer === 'create' || drawer === 'password'">
            <NFormItem label="New password" feedback="At least 12 characters and at most 72 UTF-8 bytes.">
              <NInput
                v-model:value="form.password"
                type="password"
                :input-props="{ required: true, autocomplete: 'new-password', 'aria-label': 'New password' }"
              />
            </NFormItem>
            <NCheckbox v-model:checked="form.temporary" class="mb-16px">
              Require a password change on next sign-in
            </NCheckbox>
          </template>
          <div>
            <NButton type="primary" attr-type="submit" :loading="saving">
              {{ drawer === 'create' ? 'Create operator' : 'Save changes' }}
            </NButton>
          </div>
        </NForm>
      </NDrawerContent>
    </NDrawer>
    <ConsoleConfirm
      v-if="removeTarget"
      v-model:show="removeOpen"
      title="Remove operator?"
      :message="`Remove ${removeTarget.email} and revoke their active console sessions?`"
      :action="() => deleteOperator(removeTarget!.id)"
      @completed="removed"
    />
  </ConsolePage>
</template>
