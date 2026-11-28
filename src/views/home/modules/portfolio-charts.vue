<script setup lang="ts">
import { computed, watch } from 'vue';
import { useEcharts } from '@/hooks/common/echarts';
import type { ECOption } from '@/hooks/common/echarts';

const props = defineProps<{
  activity?: { label: string; count: number }[];
  activityError: string;
  succeeded?: number;
  failed?: number;
  activityLoading: boolean;
  admin: boolean;
  enabled?: number;
  disabled?: number;
  loading: boolean;
}>();

const palette = ['#36ad6a', '#a3aed4'];
const statusData = computed(() => [
  { name: 'Enabled', value: props.enabled ?? 0, itemStyle: { color: palette[0] } },
  { name: 'Disabled', value: props.disabled ?? 0, itemStyle: { color: palette[1] } }
]);
const total = computed(() => statusData.value.reduce((sum, item) => sum + item.value, 0));

function trendOptions(): ECOption {
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 12, right: 18, top: 22, bottom: 9, containLabel: true },
    xAxis: { type: 'category', boundaryGap: false, data: props.activity?.map(day => day.label) ?? [] },
    yAxis: { type: 'value', minInterval: 1 },
    series: [
      {
        name: 'MACP invocations',
        type: 'line',
        smooth: true,
        symbolSize: 7,
        color: '#646cff',
        areaStyle: { opacity: 0.1 },
        data: props.activity?.map(day => day.count) ?? []
      }
    ]
  };
}

function statusOptions(): ECOption {
  return {
    tooltip: { trigger: 'item' },
    series: [
      { name: 'Applications', type: 'pie', radius: ['58%', '82%'], label: { show: false }, data: statusData.value }
    ]
  };
}

const { domRef: trendDom, updateOptions: updateTrend } = useEcharts(trendOptions);
const { domRef: statusDom, updateOptions: updateStatus } = useEcharts(statusOptions);
watch(
  () => props.activity,
  () => {
    void updateTrend(trendOptions);
  }
);
watch(statusData, () => {
  void updateStatus(statusOptions);
});
</script>

<template>
  <section :class="['chart-grid', { 'chart-grid--solo': !admin }]">
    <NCard v-if="admin" title="Platform activity" :bordered="false" class="card-wrapper">
      <template #header-extra><NText depth="3" class="text-12px">7 days · UTC</NText></template>
      <NAlert v-if="activityError" type="error" role="alert">{{ activityError }}</NAlert>
      <NSpin v-else :show="activityLoading">
        <div
          ref="trendDom"
          class="h-206px"
          role="img"
          :aria-label="
            activity?.map(day => `${day.label}: ${day.count} MACP invocations`).join('; ') || 'MACP activity'
          "
        />
        <div class="flex flex-wrap gap-12px text-13px">
          <NText depth="3">
            Succeeded
            <strong>{{ succeeded ?? '—' }}</strong>
          </NText>
          <NText depth="3">
            Failed
            <strong>{{ failed ?? '—' }}</strong>
          </NText>
        </div>
      </NSpin>
    </NCard>
    <NCard title="App overview" :bordered="false" class="card-wrapper">
      <NSpin :show="loading">
        <div class="relative h-180px">
          <div ref="statusDom" class="h-full" aria-hidden="true" />
          <div
            v-if="enabled !== undefined"
            class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
          >
            <strong class="text-26px leading-tight">{{ total }}</strong>
            <NText depth="3" class="text-12px">Apps</NText>
          </div>
        </div>
        <div class="flex flex-wrap justify-center gap-16px">
          <span v-for="item in statusData" :key="item.name" class="flex items-center gap-6px text-13px">
            <span class="status-dot" :style="{ backgroundColor: item.itemStyle.color }" />
            {{ item.name }}
            <strong>{{ enabled === undefined ? '—' : item.value }}</strong>
          </span>
        </div>
      </NSpin>
    </NCard>
  </section>
</template>

<style scoped>
.chart-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
  gap: 16px;
}
.chart-grid--solo {
  grid-template-columns: minmax(0, 1fr);
}
.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
@container (max-width: 720px) {
  .chart-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
