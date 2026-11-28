<script setup lang="ts">
import { ref, watch } from 'vue';
import type { ApiError } from '@/service/request';

const props = defineProps<{
  title: string;
  message: string;
  action: () => Promise<{ error: ApiError | null }>;
}>();
const emit = defineEmits<{ completed: [] }>();
const show = defineModel<boolean>('show', { required: true });
const saving = ref(false);
const error = ref('');
watch(show, () => {
  error.value = '';
});

async function confirm() {
  if (saving.value) return;
  saving.value = true;
  const result = await props.action();
  saving.value = false;
  if (result.error) {
    error.value = result.error.message;
    return;
  }
  emit('completed');
  show.value = false;
}
</script>

<template>
  <NModal
    v-model:show="show"
    preset="card"
    :title="title"
    :mask-closable="!saving"
    :close-on-esc="!saving"
    :closable="!saving"
    class="w-440px max-w-[calc(100vw-32px)]"
  >
    <NAlert v-if="error" type="error" role="alert" class="mb-12px">{{ error }}</NAlert>
    <p class="m-0">{{ message }}</p>
    <template #footer>
      <NSpace justify="end">
        <NButton :disabled="saving" @click="show = false">Cancel</NButton>
        <NButton type="error" :loading="saving" @click="confirm">Confirm</NButton>
      </NSpace>
    </template>
  </NModal>
</template>
