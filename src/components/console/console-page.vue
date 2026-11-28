<script setup lang="ts">
defineProps<{ title: string; description?: string; icon: string }>();
</script>

<template>
  <div class="console-page">
    <header class="page-heading">
      <div class="heading-icon"><SvgIcon :icon="icon" aria-hidden="true" class="text-24px" /></div>
      <div class="min-w-0 flex-1">
        <h1>{{ title }}</h1>
        <NText v-if="description" depth="3">{{ description }}</NText>
      </div>
      <div v-if="$slots.actions" class="page-actions"><slot name="actions" /></div>
    </header>
    <slot />
  </div>
</template>

<style scoped>
.console-page {
  display: grid;
  gap: 20px;
  min-width: 0;
  container-type: inline-size;
}
.page-heading {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 4px 0;
}
.page-heading h1 {
  margin: 0 0 3px;
  font-size: clamp(24px, 3vw, 32px);
  font-weight: 730;
  line-height: 1.2;
  letter-spacing: -0.035em;
}
.heading-icon {
  display: grid;
  place-items: center;
  flex: 0 0 48px;
  height: 48px;
  border-radius: 13px;
  background: color-mix(in srgb, rgb(var(--primary-color, 100 108 255)) 12%, transparent);
  color: rgb(var(--primary-color, 100 108 255));
}
.page-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
@media (max-width: 680px) {
  .page-heading {
    flex-wrap: wrap;
  }
  .page-actions {
    flex-basis: 100%;
  }
}
</style>
