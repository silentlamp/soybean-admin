<script setup lang="ts">
import { computed } from 'vue';
import { listApps } from '@/service/api/console';
import { listAudit, listOperators } from '@/service/api/console-admin';
import { useAuthStore } from '@/store/modules/auth';
import { allPages, useConsoleQuery, useWorkspaceScope } from '@/hooks/common/console';
import ConsolePage from '@/components/console/console-page.vue';
import { auditLabel, formatConsoleDate } from '@/components/console/labels';
import OperatorPassword from './modules/operator-password.vue';

const auth = useAuthStore();
const { workspaces, selected, options, select, loading, error, refresh } = useWorkspaceScope();
const admin = computed(() => auth.userInfo.canManagePlatform && !auth.userInfo.passwordChangeRequired);
const {
  data: operatorData,
  error: operatorError,
  refresh: refreshOperators
} = useConsoleQuery(signal => (admin.value ? listOperators({ page: 1, size: 1 }, signal) : undefined));
const {
  data: visibleApps,
  error: appError,
  refresh: refreshApps
} = useConsoleQuery(signal => {
  const workspace = selected.value;
  if (!workspace || workspace.appCount !== undefined) return undefined;
  return allPages(page => listApps(workspace.id, page, 100, signal), signal);
});
const totalApps = computed(() => selected.value?.appCount ?? visibleApps.value?.length);
const enabledApps = computed(
  () => selected.value?.enabledAppCount ?? visibleApps.value?.filter(app => app.enabled).length
);
const pausedApps = computed(() =>
  totalApps.value === undefined || enabledApps.value === undefined ? undefined : totalApps.value - enabledApps.value
);
const scopeQuery = computed(() => ({ workspace: selected.value?.id }));
const {
  data: activity,
  loading: activityLoading,
  error: activityError,
  refresh: refreshActivity
} = useConsoleQuery(signal =>
  admin.value && selected.value ? listAudit({ page: 1, size: 6, workspaceId: selected.value.id }, signal) : undefined
);
const {
  data: macpTotals,
  error: macpError,
  refresh: refreshMacp
} = useConsoleQuery<{ success: number; failed: number }>(signal => {
  if (!admin.value || !selected.value) return undefined;
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  const scope = { workspaceId: selected.value.id, page: 1, size: 1, action: 'app.macp.invoke', since };
  return Promise.all([listAudit({ ...scope, status: '1' }, signal), listAudit({ ...scope, status: '2' }, signal)]).then(
    ([successful, failed]) => {
      if (successful.error) return { data: null, error: successful.error };
      if (failed.error) return { data: null, error: failed.error };
      return { data: { success: successful.data.totalElements, failed: failed.data.totalElements }, error: null };
    }
  );
});
const metricCards = computed(() =>
  [
    {
      label: 'Workspaces',
      value: loading.value ? undefined : workspaces.value.length,
      icon: 'mdi:view-grid-outline',
      tone: 'violet',
      route: 'workspaces'
    },
    {
      label: selected.value?.canManage ? 'Registered apps' : 'Accessible apps',
      value: totalApps.value,
      icon: 'mdi:apps',
      tone: 'blue',
      route: 'applications'
    },
    {
      label: 'Enabled apps',
      value: enabledApps.value,
      icon: 'mdi:check-circle-outline',
      tone: 'green',
      route: 'applications'
    },
    admin.value
      ? {
          label: 'Enabled operators',
          value: operatorData.value?.summary.enabled,
          icon: 'mdi:account-group-outline',
          tone: 'orange',
          route: 'operators'
        }
      : {
          label: 'Workspace members',
          value: selected.value?.memberCount,
          icon: 'mdi:account-group-outline',
          tone: 'orange',
          route: 'workspaces'
        }
  ].filter(card => card.label !== 'Workspace members' || selected.value?.canManage)
);

function refreshDashboard() {
  refresh();
  refreshApps();
  refreshOperators();
  refreshActivity();
  refreshMacp();
}
</script>

<template>
  <OperatorPassword v-if="auth.userInfo.passwordChangeRequired" />
  <ConsolePage
    v-else
    title="Dashboard"
    description="Overview of your workspaces, apps, and activity."
    icon="mdi:monitor-dashboard"
  >
    <template #actions>
      <NSelect
        :value="selected?.id"
        :options="options"
        :loading="loading"
        filterable
        placeholder="Select workspace"
        aria-label="Workspace"
        class="w-210px"
        @update:value="select"
      />
      <NButton secondary :loading="loading" @click="refreshDashboard">
        <template #icon><SvgIcon icon="mdi:refresh" /></template>
        Refresh
      </NButton>
    </template>
    <NAlert v-if="error || appError || operatorError" type="error" role="alert">
      {{ error || appError || operatorError }}
    </NAlert>
    <section class="overview-banner">
      <div class="overview-content">
        <p>Mirai Console</p>
        <h2>{{ selected?.name ?? 'Workspace overview' }}</h2>
        <div v-if="selected" class="mt-8px text-14px text-white/80">
          {{
            selected.description ||
            (selected.canManage
              ? 'Manage the apps and people in this workspace.'
              : 'Open the applications assigned to you.')
          }}
        </div>
        <RouterLink v-if="selected" :to="{ name: 'applications', query: scopeQuery }" class="banner-link">
          Browse applications
          <SvgIcon icon="mdi:arrow-right" aria-hidden="true" />
        </RouterLink>
        <RouterLink v-else :to="{ name: 'workspaces' }" class="banner-link">
          Open workspaces
          <SvgIcon icon="mdi:arrow-right" aria-hidden="true" />
        </RouterLink>
      </div>
    </section>
    <section class="metric-grid" aria-label="Workspace metrics">
      <RouterLink
        v-for="card in metricCards"
        :key="card.label"
        :to="{ name: card.route, query: scopeQuery }"
        class="metric"
        :class="card.tone"
      >
        <div class="metric-icon"><SvgIcon :icon="card.icon" aria-hidden="true" /></div>
        <div>
          <p>{{ card.label }}</p>
          <strong>{{ card.value?.toLocaleString() ?? '—' }}</strong>
        </div>
        <SvgIcon icon="mdi:arrow-top-right" aria-hidden="true" class="metric-arrow" />
      </RouterLink>
    </section>
    <section class="summary-grid">
      <div class="grid gap-16px">
        <NCard title="Application status" :bordered="false" class="card-wrapper">
          <template #header-extra>
            <RouterLink :to="{ name: 'applications', query: scopeQuery }" class="console-link">Manage apps</RouterLink>
          </template>
          <NEmpty
            v-if="totalApps === undefined || totalApps === 0"
            :description="totalApps === 0 ? 'No apps in this workspace' : 'Select a workspace to view app status'"
            class="py-24px"
          />
          <template v-else>
            <div class="my-12px flex items-end justify-between">
              <div>
                <strong class="text-30px">{{ enabledApps ?? '—' }}</strong>
                <NText depth="3" class="ml-6px">of {{ totalApps }} enabled</NText>
              </div>
            </div>
            <NProgress
              type="line"
              :percentage="((enabledApps ?? 0) * 100) / totalApps"
              :show-indicator="false"
              status="success"
              :height="10"
            />
            <div class="mt-18px flex flex-wrap gap-18px">
              <NText depth="3">
                <span class="legend enabled" />
                Enabled {{ enabledApps }}
              </NText>
              <NText depth="3">
                <span class="legend paused" />
                Disabled {{ pausedApps }}
              </NText>
            </div>
          </template>
        </NCard>
        <NCard v-if="admin && selected" title="MACP activity" :bordered="false" class="card-wrapper">
          <template #header-extra><NText depth="3" class="text-12px">Last 7 days</NText></template>
          <NAlert v-if="macpError" type="error" role="alert">{{ macpError }}</NAlert>
          <div v-else class="grid grid-cols-3 gap-12px">
            <NStatistic label="Invocations" :value="macpTotals ? macpTotals.success + macpTotals.failed : '—'" />
            <NStatistic label="Succeeded" :value="macpTotals?.success ?? '—'" />
            <NStatistic label="Failed" :value="macpTotals?.failed ?? '—'" />
          </div>
        </NCard>
      </div>
      <NCard v-if="admin" title="Recent activity" :bordered="false" class="card-wrapper">
        <template #header-extra>
          <RouterLink :to="{ name: 'audit', query: scopeQuery }" class="console-link">Audit log</RouterLink>
        </template>
        <NAlert v-if="activityError" type="error" role="alert">{{ activityError }}</NAlert>
        <NSpin v-else :show="activityLoading">
          <NList v-if="activity?.content?.length" hoverable>
            <NListItem v-for="event in activity.content" :key="event.id">
              <div class="flex flex-wrap items-center justify-between gap-8px">
                <div>
                  <div class="font-medium">{{ auditLabel(event.action) }}</div>
                  <NText depth="3" class="text-12px">{{ formatConsoleDate(event.createdAt) }}</NText>
                </div>
                <NTag size="small" round :bordered="false" :type="event.status === '1' ? 'success' : 'error'">
                  {{ event.status === '1' ? 'Success' : 'Failed' }}
                </NTag>
              </div>
            </NListItem>
          </NList>
          <NEmpty v-else description="No activity to show" class="py-24px" />
        </NSpin>
      </NCard>
      <NCard v-else title="Workspace access" :bordered="false" class="card-wrapper">
        <p v-if="selected" class="mt-0">
          Your role is
          <strong>{{ selected.role === '1' ? 'Workspace lead' : 'Member' }}</strong>
          in {{ selected.name }}.
        </p>
        <NEmpty v-else description="No workspace selected" />
        <RouterLink v-if="selected" :to="{ name: 'workspaces', query: scopeQuery }" class="console-link">
          Open workspace
        </RouterLink>
      </NCard>
    </section>
  </ConsolePage>
</template>

<style scoped>
.overview-banner {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: clamp(24px, 4.5vw, 44px);
  border-radius: 16px;
  color: white;
  background: linear-gradient(112deg, #342271 0%, #5242a9 61%, #3464aa 100%);
}
.overview-banner::before,
.overview-banner::after {
  content: '';
  position: absolute;
  z-index: -1;
  inset: auto -45px -290px auto;
  width: 650px;
  height: 600px;
  border-radius: 50%;
  border: 1px solid #ffffff35;
  box-shadow:
    0 0 0 34px #ffffff10,
    0 0 0 68px #ffffff0b,
    0 0 0 102px #ffffff06;
  transform: rotate(-33deg);
}
.overview-banner::after {
  inset: -420px 3% auto auto;
  background: #eef3ff0b;
}
.overview-content {
  max-width: 580px;
}
.overview-content p {
  margin: 0 0 5px;
  font-size: 13px;
  color: #e1dcff;
}
.overview-content h2 {
  margin: 0;
  font-size: clamp(24px, 4vw, 40px);
  line-height: 1.18;
  letter-spacing: -0.04em;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.banner-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #302674;
  background: white;
  border-radius: 7px;
  padding: 9px 13px;
  margin-top: 19px;
  font-size: 13px;
  font-weight: 650;
}
.banner-link:hover {
  background: #f1ecff;
}
.metric-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}
.metric {
  position: relative;
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 16px;
  border: 1px solid color-mix(in srgb, var(--tone) 20%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--tone) 8%, var(--n-color, transparent));
  color: inherit;
  transition: border-color 0.16s;
}
.metric:hover {
  border-color: var(--tone);
}
.metric.violet {
  --tone: #7361db;
}
.metric.blue {
  --tone: #4080db;
}
.metric.green {
  --tone: #26986a;
}
.metric.orange {
  --tone: #cc8538;
}
.metric-icon {
  display: grid;
  place-items: center;
  flex: 0 0 42px;
  height: 42px;
  border-radius: 11px;
  color: var(--tone);
  background: color-mix(in srgb, var(--tone) 15%, transparent);
  font-size: 22px;
}
.metric p {
  margin: 0 15px 1px 0;
  font-size: 13px;
}
.metric strong {
  font-size: 25px;
  line-height: 1.18;
  font-variant-numeric: tabular-nums;
}
.metric-arrow {
  position: absolute;
  top: 13px;
  right: 12px;
  color: var(--tone);
}
.summary-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
  gap: 16px;
  align-items: start;
}
.console-link {
  color: rgb(var(--primary-color, 100 108 255));
  font-weight: 550;
}
.legend {
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 100%;
  margin-right: 4px;
}
.legend.enabled {
  background: #36ad6a;
}
.legend.paused {
  background: #b1b4bf;
}
@container (max-width: 740px) {
  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container (max-width: 345px) {
  .metric {
    padding: 12px;
    gap: 8px;
  }
  .metric-icon {
    flex-basis: 32px;
    height: 32px;
    font-size: 17px;
  }
  .metric-arrow {
    display: none;
  }
}
@container (max-width: 700px) {
  .summary-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
