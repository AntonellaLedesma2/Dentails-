import { deepStrictEqual, ok } from 'node:assert';
import { test } from 'node:test';

const { resourcesForRole, visibleResourcesForRole } = require('./realtimePermissions');

test('each role receives only the modules its API role can read', () => {
  deepStrictEqual(resourcesForRole('administrador'), [
    'appointments', 'patients', 'users', 'dentists', 'treatments', 'catalog', 'payments', 'absences',
  ]);
  deepStrictEqual(resourcesForRole('recepcion'), [
    'appointments', 'patients', 'dentists', 'treatments', 'payments', 'absences',
  ]);
  deepStrictEqual(resourcesForRole('odontologo'), [
    'appointments', 'patients', 'treatments', 'catalog', 'clinicalRecords', 'absences',
  ]);
  deepStrictEqual(resourcesForRole('usuario'), ['dentists']);
});

test('clinical and administrative resource names are filtered from unauthorized events', () => {
  const changed = ['patients', 'clinicalRecords', 'payments', 'users', 'unknown'];
  deepStrictEqual(visibleResourcesForRole(changed, 'recepcion'), ['patients', 'payments']);
  deepStrictEqual(visibleResourcesForRole(changed, 'odontologo'), ['patients', 'clinicalRecords']);
  deepStrictEqual(visibleResourcesForRole(changed, 'usuario'), []);
  ok(!visibleResourcesForRole(changed, 'recepcion').includes('clinicalRecords'));
});
