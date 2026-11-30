import { useEffect, useRef } from 'react';

export type DataResource =
  | 'appointments'
  | 'patients'
  | 'users'
  | 'dentists'
  | 'treatments'
  | 'catalog'
  | 'payments'
  | 'clinicalRecords'
  | 'absences';

type Listener = () => void;

const listeners = new Map<DataResource, Set<Listener>>();
const pendingResources = new Set<DataResource>();
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

export function subscribeDataRefresh(resource: DataResource, listener: Listener) {
  const resourceListeners = listeners.get(resource) ?? new Set<Listener>();
  resourceListeners.add(listener);
  listeners.set(resource, resourceListeners);
  return () => {
    resourceListeners.delete(listener);
    if (resourceListeners.size === 0) listeners.delete(resource);
  };
}

export function notifyDataRefresh(...resources: DataResource[]) {
  resources.forEach((resource) => pendingResources.add(resource));
  if (refreshTimer) return;
  // Coalesce the local mutation notification with its matching server event.
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    const changedResources = Array.from(pendingResources);
    pendingResources.clear();
    const callbacks = new Set<Listener>();
    changedResources.forEach((resource) => listeners.get(resource)?.forEach((listener) => callbacks.add(listener)));
    callbacks.forEach((listener) => listener());
  }, 60);
}

export function useDataRefresh(resources: DataResource | DataResource[], reload: () => unknown) {
  const reloadRef = useRef(reload);
  const resourceKey = Array.isArray(resources) ? resources.join('|') : resources;

  useEffect(() => {
    reloadRef.current = reload;
  }, [reload]);

  useEffect(() => {
    const unsubscribe = resourceKey.split('|').map((resource) =>
      subscribeDataRefresh(resource as DataResource, () => {
        void Promise.resolve().then(() => reloadRef.current()).catch(() => {});
      }),
    );
    return () => unsubscribe.forEach((dispose) => dispose());
  }, [resourceKey]);
}
