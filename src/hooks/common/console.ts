import { computed, ref, shallowRef, watch, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { listWorkspaces } from '@/service/api/console';
import type { Page, Workspace } from '@/service/api/console';
import type { ApiError } from '@/service/request';
import { useAuthStore } from '@/store/modules/auth';

type ReadResult<T> = { data: T; error: null } | { data: null; error: ApiError };

export function useConsoleQuery<T>(load: (signal: AbortSignal) => Promise<ReadResult<T>> | undefined) {
  const data = shallowRef<T>();
  const error = ref('');
  const loading = ref(false);
  const revision = ref(0);

  watchEffect(onCleanup => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    void revision.value;
    const pending = load(controller.signal);
    error.value = '';
    data.value = undefined;
    loading.value = Boolean(pending);
    if (!pending) return;
    void pending.then(result => {
      if (controller.signal.aborted) return;
      loading.value = false;
      data.value = result.data ?? undefined;
      error.value = result.error?.message ?? '';
    });
  });

  return {
    data,
    error,
    loading,
    refresh: () => {
      revision.value += 1;
    }
  };
}

export async function allPages<T>(
  read: (page: number) => Promise<ReadResult<Page<T>>>,
  signal: AbortSignal,
  size = 100
): Promise<ReadResult<T[]>> {
  const items: T[] = [];
  let page = 1;
  while (!signal.aborted) {
    const result = await read(page);
    if (result.error) return { data: null, error: result.error };
    const content = result.data.content ?? [];
    items.push(...content);
    if (content.length < size || page * size >= result.data.totalElements) return { data: items, error: null };
    page += 1;
  }
  return { data: null, error: { code: 'cancelled', message: 'Request cancelled.' } };
}

export function useWorkspaceScope(mode: 'workspace' | 'all' = 'workspace') {
  const route = useRoute();
  const router = useRouter();
  const auth = useAuthStore();
  const cache = shallowRef<Workspace[]>([]);
  const storageKey = computed(() => `mirai-console-workspace:${auth.userInfo.userId}`);
  const storedId = ref<string | null>(sessionStorage.getItem(storageKey.value));
  watch(storageKey, key => {
    storedId.value = sessionStorage.getItem(key);
  });
  const directory = useConsoleQuery(signal => {
    if (auth.userInfo.passwordChangeRequired) return undefined;
    return allPages(page => listWorkspaces(page, 100, signal), signal).then(result => {
      if (!signal.aborted) cache.value = result.data ?? [];
      return result;
    });
  });
  const selected = computed(() => {
    const id = route.query.workspace;
    if (typeof id === 'string') return cache.value.find(row => row.id === id);
    if (mode === 'all') return undefined;
    return (
      cache.value.find(row => row.id === storedId.value) ??
      cache.value.find(row => (row.appCount ?? 0) > 0) ??
      cache.value[0]
    );
  });
  watch(
    () => selected.value?.id,
    id => {
      if (!id || mode === 'all') return;
      storedId.value = id;
      sessionStorage.setItem(storageKey.value, id);
    }
  );
  const options = computed(() => cache.value.map(row => ({ label: row.name, value: row.id })));
  function select(id: string | null) {
    void router.replace({ query: { ...route.query, workspace: id || undefined, app: undefined } });
  }
  return {
    workspaces: cache,
    selected,
    options,
    select,
    loading: directory.loading,
    error: directory.error,
    refresh: directory.refresh
  };
}
