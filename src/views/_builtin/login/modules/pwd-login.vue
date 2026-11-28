<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { validateOperatorPassword } from '@/utils/operator-password';
import { useAuthStore } from '@/store/modules/auth';

const auth = useAuthStore();
const form = reactive({ email: '', password: '' });
const passwordError = ref('');

watch(
  () => form.password,
  () => {
    passwordError.value = '';
  }
);

async function signIn() {
  const email = form.email.trim();
  if (!email || auth.loginLoading) return;
  passwordError.value = validateOperatorPassword(form.password);
  if (passwordError.value) return;
  await auth.login(email, form.password);
}
</script>

<template>
  <NForm :model="form" size="large" @submit.prevent="signIn">
    <NAlert v-if="auth.loginError" class="mb-16px" type="error" role="alert">
      {{ auth.loginError }}
    </NAlert>
    <NFormItem label="Email" path="email">
      <NInput
        v-model:value="form.email"
        placeholder="you@example.com"
        :input-props="{
          'aria-label': 'Email',
          autocomplete: 'username',
          inputmode: 'email',
          required: true,
          type: 'email'
        }"
      />
    </NFormItem>
    <NFormItem
      label="Password"
      path="password"
      :validation-status="passwordError ? 'error' : undefined"
      :feedback="passwordError"
    >
      <NInput
        v-model:value="form.password"
        type="password"
        show-password-on="click"
        :input-props="{ 'aria-label': 'Password', autocomplete: 'current-password', required: true }"
      />
    </NFormItem>
    <NButton type="primary" attr-type="submit" block :loading="auth.loginLoading">Sign in</NButton>
  </NForm>
</template>
