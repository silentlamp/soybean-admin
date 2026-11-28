import type { RouteMeta } from 'vue-router';
import type { RouteKey } from '@elegant-router/types';
import ElegantVueRouter from '@elegant-router/vue/vite';

export function setupElegantRouter() {
  return ElegantVueRouter({
    layouts: {
      base: 'src/layouts/base-layout/index.vue',
      blank: 'src/layouts/blank-layout/index.vue'
    },
    routePathTransformer(routeName, routePath) {
      const key = routeName as RouteKey;

      if (key === 'login') {
        const modules: UnionKey.LoginModule[] = ['pwd-login', 'code-login', 'register', 'reset-pwd', 'bind-wechat'];

        const moduleReg = modules.join('|');

        return `/login/:module(${moduleReg})?`;
      }

      return routePath;
    },
    onRouteMetaGen(routeName) {
      const key = routeName as RouteKey;

      const constantRoutes: RouteKey[] = ['login', '403', '404', '500'];

      const meta: Partial<RouteMeta> = {
        title: key,
        i18nKey: `route.${key}` as App.I18n.I18nKey
      };

      const consolePages: Record<string, { icon: string; order: number; roles?: string[] }> = {
        home: { icon: 'mdi:monitor-dashboard', order: 1 },
        applications: { icon: 'mdi:apps', order: 2 },
        workspaces: { icon: 'mdi:view-grid-outline', order: 3 },
        operators: { icon: 'mdi:account-group-outline', order: 4, roles: ['1'] },
        audit: { icon: 'mdi:clipboard-text-clock-outline', order: 5, roles: ['1'] }
      };
      Object.assign(meta, consolePages[key]);

      if (constantRoutes.includes(key)) {
        meta.constant = true;
      }

      return meta;
    }
  });
}
