export {};
const pool = require('../config/db');
const { visibleResourcesForRole, resourcesForRole } = require('./realtimePermissions');

const resourceByPrefix = [
  ['/api/auth/register', ['patients', 'users']],
  ['/api/absence-requests', ['absences', 'appointments']],
  ['/api/clinical-records', ['clinicalRecords', 'patients', 'treatments']],
  ['/api/treatment-catalog', ['catalog', 'treatments']],
  ['/api/appointments', ['appointments']],
  ['/api/patients', ['patients', 'appointments', 'clinicalRecords']],
  ['/api/users', ['users', 'dentists', 'appointments']],
  ['/api/treatments', ['treatments', 'clinicalRecords']],
  ['/api/payments', ['payments']],
];

function resourcesForRequest(path, role) {
  const match = resourceByPrefix.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  if (!match) return [];
  // A patient appointment request can also create or attach that patient's
  // own profile, so keep staff patient lists in sync with the same write.
  if (match[0] === '/api/appointments' && role === 'usuario') return [...new Set([...match[1], 'patients'])];
  return match[1];
}

async function recordChange(resources) {
  if (!resources.length) return;
  await pool.execute('INSERT INTO cambios_sistema (recursos) VALUES (?)', [resources.join(',')]);
}

function roleChangeFilter(role) {
  const resources = resourcesForRole(role);
  return {
    sql: resources.length ? `(${resources.map(() => 'FIND_IN_SET(?, recursos) > 0').join(' OR ')})` : '0 = 1',
    values: resources,
  };
}

async function getLatestChangeId(role) {
  const filter = roleChangeFilter(role);
  const [rows] = await pool.execute(
    `SELECT COALESCE(MAX(id), 0) AS latest_id FROM cambios_sistema WHERE ${filter.sql}`,
    filter.values,
  );
  return String(rows[0]?.latest_id || 0);
}

async function getChangesAfter(after, role) {
  const filter = roleChangeFilter(role);
  const [rows] = await pool.execute(
    `SELECT id, recursos FROM cambios_sistema WHERE id > ? AND ${filter.sql} ORDER BY id ASC LIMIT 200`,
    [String(after), ...filter.values]
  );
  const latest = rows.length < 200 ? await getLatestChangeId(role) : String(rows[rows.length - 1].id);
  return {
    changes: rows.map((row) => ({
      id: String(row.id),
      resources: visibleResourcesForRole(String(row.recursos).split(',').filter(Boolean), role),
    })),
    cursor: String(latest),
  };
}

function trackChanges(req, res, next) {
  const method = String(req.method || '').toUpperCase();
  // Login, OAuth, token refresh, 2FA and logout remain outside data-sync tracking.
  const isPatientRegistration = req.path === '/api/auth/register';
  if (method === 'GET' || method === 'HEAD' || (req.path.startsWith('/api/auth') && !isPatientRegistration) || req.path.startsWith('/api/sync')) {
    return next();
  }

  const resources = resourcesForRequest(req.path, req.user?.rol);
  if (!resources.length) return next();

  // Persist the change journal before sending a successful response. That way
  // the caller only observes a confirmed write after its change is recoverable
  // by live sockets and by clients reconnecting later.
  const sendJson = res.json.bind(res);
  let recording;
  res.json = function trackedJson(body) {
    if (recording) return recording;
    if (res.statusCode < 200 || res.statusCode >= 400) return sendJson(body);
    recording = recordChange(resources)
      .catch((error) => {
        console.error('[Sync] No se pudo registrar el cambio:', error.message);
      })
      .then(() => sendJson(body));
    return recording;
  };
  return next();
}

module.exports = { trackChanges, getLatestChangeId, getChangesAfter };
