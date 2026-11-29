import { useEffect, useRef } from 'react';

export type DataResource =
  | 'appointments'
  | 'patients'
  | 'users'
  | 'treatments'
  | 'catalog'
  | 'payments'
  | 'clinicalRecords'
  | 'absences';

type Listener = () => void;

const listeners = new Map<DataResource, Set<Listener>>();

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
  const callbacks = new Set<Listener>();
  resources.forEach((resource) => listeners.get(resource)?.forEach((listener) => callbacks.add(listener)));
  callbacks.forEach((listener) => listener());
}

export function useDataRefresh(resources: DataResource | DataResource[], reload: () => unknown) {
  const reloadRef = useRef(reload);
  const resourceKey = Array.isArray(resources) ? resources.join('|') : resources;

  useEffect(() => {
    reloadRef.current = reload;
  }, [reload]);

  useEffect(() => {
    const unsubscribe = resourceKey.split('|').map((resource) =>
      subscribeDataRefresh(resource as DataResource, () => { void reloadRef.current(); }),
    );
    return () => unsubscribe.forEach((dispose) => dispose());
  }, [resourceKey]);
}
