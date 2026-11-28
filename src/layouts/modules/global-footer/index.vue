<script setup lang="ts">
defineOptions({
  name: 'GlobalFooter'
});
</script>

<template>
  <DarkModeContainer class="h-full flex-center gap-7px text-12px">
    <span>Mirai Console</span>
    <span aria-hidden="true" class="opacity-50">·</span>
    <a
      class="opacity-70 hover:opacity-100"
      href="https://github.com/soybeanjs/soybean-admin/blob/main/LICENSE"
      target="_blank"
      rel="noopener noreferrer"
    >
      Soybean Admin license
    </a>
  </DarkModeContainer>
</template>

<style scoped></style>
