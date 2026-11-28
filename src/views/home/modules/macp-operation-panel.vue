<script setup lang="ts">
import { computed, h, ref, watch } from 'vue';
import { NButton, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { getDescriptor, getOperations, invokeOperation } from '@/service/api/console';
import type { Descriptor, Invocation, ManagedApp, Operation } from '@/service/api/console';

defineOptions({ name: 'MacpOperationPanel' });

const props = defineProps<{ app: ManagedApp }>();
const emit = defineEmits<{ close: [] }>();

const catalog = ref<Operation[]>([]);
const descriptor = ref<Descriptor>();
const activeOperation = ref<Operation>();
const search = ref('');
const revision = ref(0);
const loading = ref(false);
const catalogError = ref('');
const descriptorError = ref('');
const runError = ref('');
const running = ref(false);
const confirmOpen = ref(false);
const pendingRequest = ref<Invocation>();
const writeKeys = new Map<string, string>();
interface ResultRow {
  key: number;
  values: Record<string, unknown>;
}

const resultRows = ref<ResultRow[]>([]);
const pathValues = ref<Record<string, string>>({});
const queryInput = ref('');
const bodyInput = ref('');
const resultText = ref('');

const operations = computed(() => {
  const filter = search.value.trim().toLowerCase();
  return catalog.value.filter(item => `${item.name} ${item.id}`.toLowerCase().includes(filter));
});
const pathKeys = computed(() =>
  Array.from((activeOperation.value?.path ?? '').matchAll(/\{([^{}]+)\}/g), match => match[1])
);
const resultColumns = computed<DataTableColumns<ResultRow>>(() => {
  const first = resultRows.value[0];
  if (!first) return [];
  return Object.keys(first.values)
    .slice(0, 8)
    .map(key => ({
      key,
      title: key,
      render: row =>
        typeof row.values[key] === 'object' ? JSON.stringify(row.values[key]) : String(row.values[key] ?? '—')
    }));
});
const schemaText = computed(() => JSON.stringify(activeOperation.value?.requestSchema ?? {}, null, 2));
const columns: DataTableColumns<Operation> = [
  { title: 'Operation', key: 'name' },
  { title: 'Operation ID', key: 'id' },
  {
    title: 'Access',
    key: 'requiredAccess',
    render: row =>
      h(NTag, { size: 'small', type: row.requiredAccess === 'write' ? 'warning' : 'info' }, () => row.requiredAccess)
  },
  {
    title: 'Action',
    key: 'action',
    render: row =>
      h(
        NButton,
        { size: 'small', disabled: running.value || confirmOpen.value, onClick: () => selectOperation(row) },
        () => 'Select'
      )
  }
];

watch(
  revision,
  async (_, __, onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    loading.value = true;
    catalogError.value = '';
    descriptorError.value = '';
    const [metadata, operationsResult] = await Promise.all([
      getDescriptor(props.app.id, controller.signal),
      getOperations(props.app.id, controller.signal)
    ]);
    if (controller.signal.aborted) return;
    loading.value = false;
    descriptor.value = metadata.data ?? undefined;
    descriptorError.value = metadata.error?.message ?? '';
    if (operationsResult.error) {
      catalog.value = [];
      activeOperation.value = undefined;
      catalogError.value = operationsResult.error.message;
      return;
    }
    catalog.value = operationsResult.data.operations;
    const selected = catalog.value.find(operation => operation.id === activeOperation.value?.id);
    if (selected) {
      activeOperation.value = selected;
    } else {
      activeOperation.value = undefined;
    }
  },
  { immediate: true }
);

function selectOperation(operation: Operation) {
  if (activeOperation.value?.id === operation.id) return;
  activeOperation.value = operation;
  pathValues.value = {};
  queryInput.value = '';
  bodyInput.value = '';
  resultText.value = '';
  runError.value = '';
  resultRows.value = [];
}

function parseJSON(text: string, field: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${field} must contain valid JSON.`);
  }
}

function prepareInvocation(): Invocation {
  const parameters = pathKeys.value.map(key => [key, pathValues.value[key]?.trim() ?? ''] as const);
  const missing = parameters.find(([, value]) => !value);
  if (missing) throw new Error(`Enter a value for ${missing[0]}.`);
  const payload: Invocation = { pathParameters: Object.fromEntries(parameters) };
  if (queryInput.value.trim()) {
    const query = parseJSON(queryInput.value, 'Query parameters');
    if (
      !query ||
      typeof query !== 'object' ||
      Array.isArray(query) ||
      Object.values(query).some(value => typeof value !== 'string')
    ) {
      throw new Error('Query parameters must be a JSON object with string values.');
    }
    payload.query = query as Record<string, string>;
  }
  if (bodyInput.value.trim()) payload.body = parseJSON(bodyInput.value, 'Request body');
  return payload;
}

async function execute(operation: Operation, payload: Invocation) {
  if (running.value) return;
  running.value = true;
  resultText.value = '';
  resultRows.value = [];
  runError.value = '';
  const { data, error } = await invokeOperation(props.app.id, operation.id, payload);
  running.value = false;
  if (error) {
    const fields = error.fields?.map(field => `${field.field} (${field.code})`).join(', ');
    runError.value = fields ? `${error.message} ${fields}` : error.message;
    return;
  }
  if (operation.requiredAccess === 'write') {
    const { pathParameters, query, body } = payload;
    writeKeys.delete(JSON.stringify([operation.id, { pathParameters, query, body }]));
  }
  resultText.value = JSON.stringify(data ?? null, null, 2);
  if (data && typeof data === 'object' && 'content' in data && Array.isArray(data.content)) {
    resultRows.value = data.content.flatMap((row, key) =>
      row && typeof row === 'object' && !Array.isArray(row) ? [{ key, values: row }] : []
    );
  }
}

function submit() {
  const operation = activeOperation.value;
  if (!operation || running.value || confirmOpen.value) return;
  runError.value = '';
  try {
    const payload = prepareInvocation();
    if (operation.requiredAccess === 'read') {
      void execute(operation, payload);
      return;
    }
    const serialized = JSON.stringify([operation.id, payload]);
    const idempotencyKey = writeKeys.get(serialized) ?? crypto.randomUUID();
    writeKeys.set(serialized, idempotencyKey);
    pendingRequest.value = { ...payload, idempotencyKey };
    confirmOpen.value = true;
  } catch (error) {
    runError.value = error instanceof Error ? error.message : 'Could not prepare the operation.';
  }
}

function confirmWrite() {
  const operation = activeOperation.value;
  if (operation && pendingRequest.value) void execute(operation, pendingRequest.value);
}
</script>

<template>
  <NCard :title="`${app.name} operations`" :bordered="false" class="card-wrapper">
    <template #header-extra>
      <NSpace>
        <NButton size="small" secondary :loading="loading" :disabled="running" @click="revision += 1">
          Refresh catalog
        </NButton>
        <NButton size="small" quaternary :disabled="running" @click="emit('close')">Close</NButton>
      </NSpace>
    </template>

    <NSpace vertical :size="16">
      <NDescriptions v-if="descriptor" :column="1" label-placement="left" size="small">
        <NDescriptionsItem label="Application ID">{{ descriptor.appId }}</NDescriptionsItem>
        <NDescriptionsItem label="Protocol">MACP {{ descriptor.protocolVersion }}</NDescriptionsItem>
        <NDescriptionsItem label="App version">{{ descriptor.version }}</NDescriptionsItem>
      </NDescriptions>
      <NAlert v-if="descriptorError" type="warning">Descriptor unavailable. {{ descriptorError }}</NAlert>
      <NAlert v-if="catalogError" type="error" role="alert">{{ catalogError }}</NAlert>
      <NInput
        v-model:value="search"
        clearable
        placeholder="Filter by name or operation ID"
        aria-label="Filter operations"
      />
      <NDataTable
        :columns="columns"
        :data="operations"
        :loading="loading"
        :row-key="row => row.id"
        :pagination="{ pageSize: 8 }"
        :scroll-x="600"
      >
        <template #empty>
          <NEmpty :description="search ? 'No matching operations' : 'No operations available'" />
        </template>
      </NDataTable>

      <NCard v-if="activeOperation" :title="activeOperation.name" size="small">
        <NForm @submit.prevent="submit">
          <NAlert v-if="runError" type="error" role="alert" class="mb-12px">{{ runError }}</NAlert>
          <NFormItem v-for="key in pathKeys" :key="key" :label="key">
            <NInput v-model:value="pathValues[key]" :input-props="{ required: true }" />
          </NFormItem>
          <NFormItem label="Query parameters" feedback="Optional JSON object with string values.">
            <NInput
              v-model:value="queryInput"
              type="textarea"
              placeholder='{"page":"1","size":"20"}'
              :autosize="{ minRows: 2, maxRows: 6 }"
            />
          </NFormItem>
          <NFormItem label="Request body" feedback="JSON body defined by the operation schema.">
            <NInput
              v-model:value="bodyInput"
              type="textarea"
              placeholder="{}"
              :autosize="{ minRows: 3, maxRows: 10 }"
            />
          </NFormItem>
          <NCollapse class="mb-16px">
            <NCollapseItem title="Request schema" name="schema">
              <pre class="m-0 whitespace-pre-wrap break-all"><code>{{ schemaText }}</code></pre>
            </NCollapseItem>
          </NCollapse>
          <NButton type="primary" attr-type="submit" :loading="running" :disabled="loading">Run operation</NButton>
        </NForm>
        <NDivider v-if="resultText" />
        <div v-if="resultText" role="status">
          <NText strong>Result</NText>
          <NDataTable
            v-if="resultColumns.length"
            class="mt-8px"
            :columns="resultColumns"
            :data="resultRows"
            :row-key="row => row.key"
            :pagination="{ pageSize: 10 }"
          />
          <NCollapse class="mt-8px" :default-expanded-names="resultColumns.length ? [] : ['result']">
            <NCollapseItem title="Response JSON" name="result">
              <NScrollbar class="max-h-360px">
                <pre class="m-0 whitespace-pre-wrap break-all"><code>{{ resultText }}</code></pre>
              </NScrollbar>
            </NCollapseItem>
          </NCollapse>
        </div>
      </NCard>
    </NSpace>

    <NModal
      v-model:show="confirmOpen"
      preset="dialog"
      title="Run write operation?"
      type="warning"
      positive-text="Run operation"
      negative-text="Cancel"
      @positive-click="confirmWrite"
    >
      Run {{ activeOperation?.name }} on {{ app.name }}. The operation can change application data.
    </NModal>
  </NCard>
</template>
