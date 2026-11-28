<script setup lang="ts">
import { reactive, ref } from 'vue';
import { validateOperatorPassword } from '@/utils/operator-password';
import { fetchChangePassword } from '@/service/api/auth';
import { useAuthStore } from '@/store/modules/auth';

const auth = useAuthStore();
const form = reactive({ currentPassword: '', password: '', confirmation: '' });
const saving = ref(false);
const errorMessage = ref('');

async function changePassword() {
  if (saving.value) return;
  errorMessage.value =
    validateOperatorPassword(form.currentPassword) || validateOperatorPassword(form.password, 'new-password');
  if (errorMessage.value) return;
  if (form.password !== form.confirmation) {
    errorMessage.value = 'The new passwords must match.';
    return;
  }
  if (form.password === form.currentPassword) {
    errorMessage.value = 'Choose a password different from the current password.';
    return;
  }
  saving.value = true;
  const { error } = await fetchChangePassword(form.currentPassword, form.password);
  saving.value = false;
  if (error) {
    errorMessage.value = error.code === 'M0203' ? 'The current password is incorrect.' : error.message;
    return;
  }
  window.$message?.success('Password updated. Sign in again to continue.');
  await auth.resetStore();
}
</script>

<template>
  <NCard title="Change your temporary password" :bordered="false" class="card-wrapper max-w-540px">
    <NForm :model="form" @submit.prevent="changePassword">
      <NAlert v-if="errorMessage" type="error" role="alert" class="mb-16px">{{ errorMessage }}</NAlert>
      <NFormItem label="Temporary password">
        <NInput
          v-model:value="form.currentPassword"
          type="password"
          :input-props="{ required: true, autocomplete: 'current-password', 'aria-label': 'Temporary password' }"
        />
      </NFormItem>
      <NFormItem label="New password" feedback="Use at least 12 characters and no more than 72 UTF-8 bytes.">
        <NInput
          v-model:value="form.password"
          type="password"
          :input-props="{ required: true, autocomplete: 'new-password', 'aria-label': 'New password' }"
        />
      </NFormItem>
      <NFormItem label="Confirm new password">
        <NInput
          v-model:value="form.confirmation"
          type="password"
          :input-props="{ required: true, autocomplete: 'new-password', 'aria-label': 'Confirm new password' }"
        />
      </NFormItem>
      <NButton type="primary" attr-type="submit" :loading="saving">Change password</NButton>
    </NForm>
  </NCard>
</template>
