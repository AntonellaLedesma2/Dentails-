export {};
const pool = require('../config/db');

const resourceByPrefix = [
  ['/api/absence-requests', ['absences']],
  ['/api/clinical-records', ['clinicalRecords', 'patients']],
  ['/api/treatment-catalog', ['catalog']],
  ['/api/appointments', ['appointments']],
  ['/api/patients', ['patients']],
  ['/api/users', ['users', 'patients']],
  ['/api/treatments', ['treatments']],
  ['/api/payments', ['payments']],
];

function resourcesForRequest(path) {
  const match = resourceByPrefix.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  return match ? match[1] : [];
}

async function recordChange(resources) {
  if (!resources.length) return;
  await pool.execute('INSERT INTO cambios_sistema (recursos) VALUES (?)', [resources.join(',')]);
}

async function getLatestChangeId() {
  const [rows] = await pool.execute('SELECT COALESCE(MAX(id), 0) AS latest_id FROM cambios_sistema');
  return String(rows[0]?.latest_id || 0);
}

async function getChangesAfter(after) {
  const [rows] = await pool.execute(
    `SELECT id, recursos FROM cambios_sistema WHERE id > ? ORDER BY id ASC LIMIT 200`,
    [String(after)]
  );
  return rows.map((row) => ({
    id: String(row.id),
    resources: String(row.recursos).split(',').filter(Boolean),
  }));
}

function trackChanges(req, res, next) {
  const method = String(req.method || '').toUpperCase();
  // Authentication and session behavior is deliberately excluded.
  if (method === 'GET' || method === 'HEAD' || req.path.startsWith('/api/auth') || req.path.startsWith('/api/sync')) {
    return next();
  }

  const resources = resourcesForRequest(req.path);
  if (!resources.length) return next();

  res.once('finish', () => {
    if (res.statusCode >= 200 && res.statusCode < 400) {
      recordChange(resources).catch((error) => {
        console.error('[Sync] No se pudo registrar el cambio:', error.message);
      });
    }
  });
  return next();
}

module.exports = { trackChanges, getLatestChangeId, getChangesAfter };
