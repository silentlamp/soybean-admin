<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { registerApp } from '@/service/api/console';
import type { ManagedApp } from '@/service/api/console';
import { deleteApp, updateApp } from '@/service/api/console-admin';
import type { AppInput } from '@/service/api/console-admin';
import ConsoleConfirm from '@/components/console/console-confirm.vue';

const props = defineProps<{ workspaceId: string; app?: ManagedApp }>();
const emit = defineEmits<{ saved: [app: ManagedApp]; deleted: [] }>();
const show = defineModel<boolean>('show', { required: true });
const saving = ref(false);
const error = ref('');
const removeOpen = ref(false);
const form = reactive<AppInput>({
  name: '',
  slug: '',
  backendBaseUrl: '',
  authBasePath: '/api/v1/auth',
  enabled: true
});

watch(show, value => {
  if (!value) return;
  Object.assign(form, {
    name: props.app?.name ?? '',
    slug: props.app?.slug ?? '',
    backendBaseUrl: props.app?.backendBaseUrl ?? '',
    authBasePath: props.app?.authBasePath ?? '/api/v1/auth',
    enabled: props.app?.enabled ?? true
  });
  error.value = '';
});

async function save() {
  if (saving.value) return;
  const payload: AppInput = {
    name: form.name.trim(),
    slug: form.slug.trim(),
    backendBaseUrl: form.backendBaseUrl.trim(),
    authBasePath: form.authBasePath.trim(),
    enabled: form.enabled
  };
  if (!payload.name || !payload.slug || !payload.backendBaseUrl) return;
  saving.value = true;
  error.value = '';
  const result = props.app ? await updateApp(props.app.id, payload) : await registerApp(props.workspaceId, payload);
  saving.value = false;
  if (result.error) {
    error.value = result.error.message;
    return;
  }
  show.value = false;
  window.$message?.success(props.app ? 'Application updated.' : 'Application registered.');
  emit('saved', result.data);
}

function deleted() {
  show.value = false;
  emit('deleted');
}
</script>

<template>
  <NDrawer v-model:show="show" :width="470" style="max-width: 100vw" :mask-closable="!saving" :close-on-esc="!saving">
    <NDrawerContent :title="app ? 'Application settings' : 'Register application'" :closable="!saving">
      <NForm @submit.prevent="save">
        <NAlert v-if="error" type="error" class="mb-12px" role="alert">{{ error }}</NAlert>
        <NFormItem label="Application name">
          <NInput v-model:value="form.name" :input-props="{ required: true, 'aria-label': 'Application name' }" />
        </NFormItem>
        <NFormItem label="Slug" feedback="Use lowercase letters, digits, and hyphens.">
          <NInput
            v-model:value="form.slug"
            :input-props="{ required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*', 'aria-label': 'Slug' }"
          />
        </NFormItem>
        <NFormItem label="Backend URL">
          <NInput
            v-model:value="form.backendBaseUrl"
            placeholder="https://api.example.com"
            :input-props="{ required: true, type: 'url', 'aria-label': 'Backend URL' }"
          />
        </NFormItem>
        <NFormItem label="Auth base path">
          <NInput
            v-model:value="form.authBasePath"
            placeholder="/api/v1/auth"
            :input-props="{ 'aria-label': 'Auth base path' }"
          />
        </NFormItem>
        <NFormItem label="Enabled"><NSwitch v-model:value="form.enabled" aria-label="Enable application" /></NFormItem>
        <NSpace justify="space-between">
          <NButton type="primary" attr-type="submit" :loading="saving">
            {{ app ? 'Save settings' : 'Register app' }}
          </NButton>
          <NButton v-if="app" type="error" tertiary :disabled="saving" @click="removeOpen = true">
            Delete application
          </NButton>
        </NSpace>
      </NForm>
    </NDrawerContent>
  </NDrawer>
  <ConsoleConfirm
    v-if="app"
    v-model:show="removeOpen"
    title="Delete application?"
    :message="`Delete ${app.name} and its explicit grants from this workspace?`"
    :action="() => deleteApp(app!.id)"
    @completed="deleted"
  />
</template>
