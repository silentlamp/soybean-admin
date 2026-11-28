<script setup lang="ts">
import { computed, h, ref, watch } from 'vue';
import { NButton } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { invokeOperation } from '@/service/api/console';
import { describeMacpError } from '@/service/api/macp-errors';

interface LessonReport {
  id: string;
  languageCode: string;
  lessonKey: string;
  revision: string;
  section: string;
  exerciseIndex: number;
  reason: string;
  note: string;
  createdAt: string;
}

interface ImportDataset {
  id: string;
  entity: string;
  imported: number;
  quarantined: number;
  duplicates: number;
  collisions: number;
  missingReferences: number;
  missingAudio: number;
}

interface ImportRun {
  id: string;
  manifestId: string;
  importerVersion: string;
  mode: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  balanced: boolean;
  excluded: number;
  datasets: ImportDataset[];
}

interface RevenueTotal {
  currency: string;
  transactions: number;
  grossMinor: string;
  earningsMinor: string;
  adjustedEarningsMinor: string;
}

type ReportRow = LessonReport | ImportRun | RevenueTotal;
interface ReportResult {
  content: ReportRow[];
  hasNext?: boolean;
}

const props = defineProps<{ appId: string; operationId: string; title: string }>();
const page = ref(1);
const size = 20;
const today = new Date().toISOString().slice(0, 10);
const from = ref(`${today.slice(0, 8)}01`);
const to = ref(today);
const dates = ref({ from: from.value, to: to.value });
const revision = ref(0);
const rows = ref<ReportRow[]>([]);
const loading = ref(false);
const hasNext = ref(false);
const errors = ref<string[]>([]);
const importDetail = ref<ImportRun>();
const showDetail = ref(false);
const isRevenue = computed(() => props.operationId === 'nihopi.finance.revenue.read');
const isImport = computed(() => props.operationId === 'nihopi.imports.runs.list');
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function formatDate(value: string | null) {
  return value ? dateFormat.format(new Date(value)) : '—';
}

function formatMoney(value: string, currency: string) {
  const formatter = new Intl.NumberFormat(undefined, { style: 'currency', currency });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  const amount = BigInt(value);
  const scale = 10n ** BigInt(digits);
  const whole = amount / scale;
  const fraction = (amount < 0n ? -amount : amount) % scale;
  return formatter
    .formatToParts(whole === 0n && amount < 0n ? -0 : whole)
    .map(part => (part.type === 'fraction' ? fraction.toString().padStart(digits, '0') : part.value))
    .join('');
}

const lessonColumns: DataTableColumns<ReportRow> = [
  { title: 'Language', key: 'languageCode' },
  { title: 'Lesson', key: 'lessonKey' },
  { title: 'Revision', key: 'revision', ellipsis: { tooltip: true }, width: 130 },
  { title: 'Section', key: 'section' },
  {
    title: 'Exercise index',
    key: 'exerciseIndex',
    render: row => ('exerciseIndex' in row && row.exerciseIndex >= 0 ? row.exerciseIndex : '—')
  },
  { title: 'Reason', key: 'reason' },
  { title: 'Note', key: 'note', width: 260, ellipsis: { tooltip: true } },
  { title: 'Submitted', key: 'createdAt', render: row => ('createdAt' in row ? formatDate(row.createdAt) : '') }
];

const importColumns: DataTableColumns<ReportRow> = [
  { title: 'Manifest', key: 'manifestId' },
  { title: 'Importer version', key: 'importerVersion' },
  { title: 'Mode', key: 'mode' },
  { title: 'Status', key: 'status' },
  { title: 'Started', key: 'startedAt', render: row => ('startedAt' in row ? formatDate(row.startedAt) : '') },
  { title: 'Finished', key: 'finishedAt', render: row => ('finishedAt' in row ? formatDate(row.finishedAt) : '') },
  {
    title: 'Datasets',
    key: 'datasets',
    render: row => {
      if (!('datasets' in row)) return '';
      return h(
        NButton,
        {
          size: 'small',
          onClick: () => {
            importDetail.value = row;
            showDetail.value = true;
          }
        },
        () => `View ${row.datasets.length} datasets`
      );
    }
  }
];

const datasetColumns: DataTableColumns<ImportDataset> = [
  { title: 'Dataset', key: 'id' },
  { title: 'Entity', key: 'entity' },
  { title: 'Imported', key: 'imported' },
  { title: 'Quarantined', key: 'quarantined' },
  { title: 'Duplicates', key: 'duplicates' },
  { title: 'Collisions', key: 'collisions' },
  { title: 'Missing references', key: 'missingReferences' },
  { title: 'Missing audio', key: 'missingAudio' }
];

const revenueColumns: DataTableColumns<ReportRow> = [
  { title: 'Currency', key: 'currency' },
  { title: 'Transactions', key: 'transactions', align: 'right' },
  {
    title: 'Gross incl. tax',
    key: 'grossMinor',
    align: 'right',
    render: row => ('grossMinor' in row ? formatMoney(row.grossMinor, row.currency) : '')
  },
  {
    title: 'Paddle earnings',
    key: 'earningsMinor',
    align: 'right',
    render: row => ('earningsMinor' in row ? formatMoney(row.earningsMinor, row.currency) : '')
  },
  {
    title: 'Earnings after adjustments',
    key: 'adjustedEarningsMinor',
    align: 'right',
    render: row => ('adjustedEarningsMinor' in row ? formatMoney(row.adjustedEarningsMinor, row.currency) : '')
  }
];

const columns = computed(() => {
  if (isRevenue.value) return revenueColumns;
  return isImport.value ? importColumns : lessonColumns;
});

watch(
  [() => props.appId, () => props.operationId, page, revision, dates],
  async ([appId, operationId, requestedPage, , range], _, onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    loading.value = true;
    errors.value = [];
    rows.value = [];
    hasNext.value = false;
    const query = isRevenue.value ? range : { page: String(requestedPage), size: String(size) };
    const { data, error } = await invokeOperation<ReportResult>(appId, operationId, { query }, controller.signal);
    if (controller.signal.aborted) return;
    loading.value = false;
    if (error) {
      errors.value = describeMacpError(error);
      return;
    }
    rows.value = data.content;
    hasNext.value = data.hasNext ?? false;
  },
  { immediate: true }
);

function applyDates() {
  dates.value = { from: from.value, to: to.value };
}
</script>

<template>
  <NCard :title="title" size="small">
    <template #header-extra>
      <NButton size="small" secondary :loading="loading" @click="revision += 1">Refresh</NButton>
    </template>

    <form v-if="isRevenue" class="mb-12px flex flex-wrap items-end gap-12px" @submit.prevent="applyDates">
      <label class="flex flex-col gap-4px">
        Billed from (UTC)
        <input v-model="from" type="date" class="rounded border border-current p-6px" required :max="to" />
      </label>
      <label class="flex flex-col gap-4px">
        Billed through (UTC)
        <input v-model="to" type="date" class="rounded border border-current p-6px" required :min="from" :max="today" />
      </label>
      <NButton type="primary" attr-type="submit" :loading="loading">Apply dates</NButton>
    </form>
    <NText v-if="isRevenue" depth="3" class="mb-12px block">
      Completed Nihopi transactions billed from {{ dates.from }} through {{ dates.to }} UTC. Earnings are Paddle
      transaction totals. Bank payouts are tracked separately.
    </NText>
    <NAlert v-if="errors.length" type="error" role="alert" class="mb-12px">
      <div v-for="(message, index) in errors" :key="index">{{ message }}</div>
    </NAlert>
    <NDataTable
      :columns="columns"
      :data="rows"
      :loading="loading"
      :row-key="row => ('id' in row ? row.id : row.currency)"
      :scroll-x="isRevenue ? 680 : 1020"
    >
      <template #empty>
        <NEmpty :description="errors.length ? 'Could not load report' : 'No records found'" />
      </template>
    </NDataTable>
    <NSpace v-if="!isRevenue" justify="end" align="center" class="mt-12px">
      <NButton size="small" :disabled="loading || page === 1" @click="page -= 1">Previous</NButton>
      <NText>Page {{ page }}</NText>
      <NButton size="small" :disabled="loading || !hasNext" @click="page += 1">Next</NButton>
    </NSpace>
    <NModal v-model:show="showDetail" preset="card" title="Import dataset results" class="w-[min(96vw,1080px)]">
      <template v-if="importDetail">
        <NDescriptions :column="1" label-placement="left" class="mb-12px">
          <NDescriptionsItem label="Run ID">{{ importDetail.id }}</NDescriptionsItem>
          <NDescriptionsItem label="Manifest">{{ importDetail.manifestId }}</NDescriptionsItem>
          <NDescriptionsItem label="Balanced counts">{{ importDetail.balanced ? 'Yes' : 'No' }}</NDescriptionsItem>
          <NDescriptionsItem label="Excluded sources">{{ importDetail.excluded }}</NDescriptionsItem>
        </NDescriptions>
        <NDataTable :columns="datasetColumns" :data="importDetail.datasets" :row-key="row => row.id" :scroll-x="900" />
      </template>
    </NModal>
  </NCard>
</template>
