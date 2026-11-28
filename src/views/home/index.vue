<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { listAppDirectory } from '@/service/api/console';
import { listAudit, listOperators } from '@/service/api/console-admin';
import { useAuthStore } from '@/store/modules/auth';
import { useConsoleQuery, useWorkspaceScope } from '@/hooks/common/console';
import ConsolePage from '@/components/console/console-page.vue';
import { auditLabel, formatConsoleDate } from '@/components/console/labels';
import OperatorPassword from './modules/operator-password.vue';
import PortfolioCharts from './modules/portfolio-charts.vue';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const appSearch = ref('');
const { workspaces, selected, options, select, loading, error, refresh } = useWorkspaceScope('all');
const admin = computed(() => auth.userInfo.canManagePlatform && !auth.userInfo.passwordChangeRequired);
const {
  data: operatorData,
  error: operatorError,
  refresh: refreshOperators
} = useConsoleQuery(signal => (admin.value ? listOperators({ page: 1, size: 1 }, signal) : undefined));
const workspaceId = computed(() => (typeof route.query.workspace === 'string' ? route.query.workspace : ''));
const {
  data: portfolio,
  error: appError,
  loading: appsLoading,
  refresh: refreshApps
} = useConsoleQuery(signal =>
  auth.userInfo.passwordChangeRequired
    ? undefined
    : listAppDirectory({ page: 1, size: 6, workspaceId: workspaceId.value }, signal)
);
const totalApps = computed(() => portfolio.value?.totalElements);
const enabledApps = computed(() => portfolio.value?.enabledCount);
const pausedApps = computed(() =>
  portfolio.value ? portfolio.value.totalElements - portfolio.value.enabledCount : undefined
);
const scopeQuery = computed(() => ({ workspace: workspaceId.value || undefined }));

function findApps() {
  void router.push({
    name: 'applications',
    query: { ...scopeQuery.value, search: appSearch.value.trim() || undefined }
  });
}

const {
  data: activity,
  loading: activityLoading,
  error: activityError,
  refresh: refreshActivity
} = useConsoleQuery(signal =>
  admin.value ? listAudit({ page: 1, size: 6, workspaceId: workspaceId.value }, signal) : undefined
);
const {
  data: dailyActivity,
  error: activityTrendError,
  loading: activityTrendLoading,
  refresh: refreshMacp
} = useConsoleQuery<{ days: { label: string; count: number }[]; succeeded: number; failed: number }>(signal => {
  if (!admin.value) return undefined;
  return loadActivityTrend(workspaceId.value, signal);
});

async function loadActivityTrend(workspace: string, signal: AbortSignal) {
  const day = 86400000;
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 6 * day;
  const format = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const dates = Array.from({ length: 7 }, (_, index) => start + index * day);
  const activityDays: { label: string; count: number }[] = [];
  for (let index = 0; index < dates.length; index += 3) {
    const batch = dates.slice(index, index + 3);
    const results = await Promise.all(
      batch.map(date =>
        listAudit(
          {
            workspaceId: workspace,
            page: 1,
            size: 1,
            action: 'app.macp.invoke',
            since: new Date(date).toISOString(),
            until: new Date(date + day - 1).toISOString().replace('Z', '999Z')
          },
          signal
        )
      )
    );
    for (const [offset, result] of results.entries()) {
      if (result.error) return { data: null, error: result.error };
      activityDays.push({ label: format.format(batch[offset]), count: result.data.totalElements });
    }
  }
  const scope = {
    workspaceId: workspace,
    page: 1,
    size: 1,
    action: 'app.macp.invoke',
    since: new Date(start).toISOString()
  };
  const [succeeded, failed] = await Promise.all([
    listAudit({ ...scope, status: '1' }, signal),
    listAudit({ ...scope, status: '2' }, signal)
  ]);
  if (succeeded.error) return { data: null, error: succeeded.error };
  if (failed.error) return { data: null, error: failed.error };
  return {
    data: { days: activityDays, succeeded: succeeded.data.totalElements, failed: failed.data.totalElements },
    error: null
  };
}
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
      label: admin.value ? 'Registered apps' : 'Accessible apps',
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
    description="Track and open applications across your workspaces."
    icon="mdi:monitor-dashboard"
  >
    <template #actions>
      <NSelect
        :value="workspaceId || null"
        :options="options"
        :loading="loading"
        filterable
        clearable
        placeholder="All workspaces"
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
    <PortfolioCharts
      :admin="admin"
      :enabled="enabledApps"
      :disabled="pausedApps"
      :loading="appsLoading"
      :activity="dailyActivity?.days"
      :succeeded="dailyActivity?.succeeded"
      :failed="dailyActivity?.failed"
      :activity-error="activityTrendError"
      :activity-loading="activityTrendLoading"
    />
    <NCard title="Applications" :bordered="false" class="card-wrapper">
      <template #header-extra>
        <RouterLink :to="{ name: 'applications', query: scopeQuery }" class="console-link">Open directory</RouterLink>
      </template>
      <form class="app-search" @submit.prevent="findApps">
        <NInput
          v-model:value="appSearch"
          maxlength="120"
          clearable
          placeholder="Search app, slug or workspace"
          aria-label="Find an application"
        >
          <template #prefix><SvgIcon icon="mdi:magnify" /></template>
        </NInput>
        <NButton secondary attr-type="submit">Find apps</NButton>
      </form>
      <NSpin :show="appsLoading">
        <div v-if="portfolio?.content?.length" class="app-launchers">
          <RouterLink
            v-for="app in portfolio.content"
            :key="app.id"
            :to="{ name: 'applications', query: { ...scopeQuery, app: app.id } }"
            class="app-launcher"
          >
            <SvgIcon icon="mdi:apps" class="launcher-icon" aria-hidden="true" />
            <span class="min-w-0 flex-1">
              <strong class="block truncate">{{ app.name }}</strong>
              <NText depth="3" class="block truncate text-12px">{{ app.workspaceName }}</NText>
            </span>
            <NTag v-if="!app.enabled" size="small" round>Disabled</NTag>
            <SvgIcon icon="mdi:arrow-top-right" aria-hidden="true" />
          </RouterLink>
        </div>
        <NEmpty v-else-if="!appsLoading && !appError" description="No applications available" />
      </NSpin>
    </NCard>
    <section class="summary-grid" :class="{ 'summary-grid--solo': !admin }">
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
      <NCard title="Quick actions" :bordered="false" class="card-wrapper">
        <div class="grid gap-8px">
          <NButton secondary @click="router.push({ name: 'applications', query: scopeQuery })">
            Manage applications
          </NButton>
          <NButton @click="router.push({ name: 'workspaces', query: scopeQuery })">Browse workspaces</NButton>
          <NButton v-if="admin" @click="router.push({ name: 'operators' })">Manage operators</NButton>
        </div>
      </NCard>
    </section>
  </ConsolePage>
</template>

<style scoped>
.app-search {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}
.app-launchers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(250px, 100%), 1fr));
  gap: 10px;
}
.app-launcher {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 11px 12px;
  border: 1px solid rgb(var(--base-text-color) / 0.14);
  border-radius: 9px;
}
.app-launcher:hover {
  border-color: rgb(var(--primary-color));
}
.launcher-icon {
  color: rgb(var(--primary-color));
  font-size: 21px;
  flex-shrink: 0;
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
.summary-grid--solo {
  grid-template-columns: minmax(0, 1fr);
}
.console-link {
  color: rgb(var(--primary-color, 100 108 255));
  font-weight: 550;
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
