export {};
const { Server } = require('socket.io');
const { verifyAccessToken } = require('./jwt');
const pool = require('../config/db');
const { resourcesForRole } = require('./realtimePermissions');

let io;

function initializeRealtime(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: true, methods: ['GET', 'POST'] },
    transports: ['websocket', 'polling'],
    pingInterval: 25000,
    pingTimeout: 20000,
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || !token) return next(new Error('Autenticación requerida'));
      const user = verifyAccessToken(token);
      if (!user?.id || !user?.rol || !['administrador', 'recepcion', 'odontologo', 'usuario'].includes(user.rol)) {
        return next(new Error('Sesión inválida'));
      }
      socket.data.user = { id: Number(user.id), rol: user.rol };
      return next();
    } catch {
      return next(new Error('Sesión vencida o inválida'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`role:${socket.data.user.rol}`);
  });

  return startChangeFeed();
}

function publishChange(resources, changeId) {
  if (!io || !resources?.length) return;
  ['administrador', 'recepcion', 'odontologo', 'usuario'].forEach((role) => {
    const allowedResources = new Set(resourcesForRole(role));
    const roleResources = resources.filter((resource) => allowedResources.has(resource));
    if (!roleResources.length) return;
    io.to(`role:${role}`).emit('system:changed', {
      id: String(changeId),
      resources: roleResources,
    });
  });
}

async function startChangeFeed() {
  // Each Render instance tails the shared TiDB journal and broadcasts to its
  // own sockets. This keeps updates working even when clients land on different
  // instances behind Render's load balancer, without requiring Redis.
  const [initialRows] = await pool.execute('SELECT COALESCE(MAX(id), 0) AS latest_id FROM cambios_sistema');
  let cursor = String(initialRows[0]?.latest_id || 0);
  let polling = false;

  const poll = async () => {
    if (polling || !io) return;
    polling = true;
    try {
      let rows;
      do {
        [rows] = await pool.execute(
          'SELECT id, recursos FROM cambios_sistema WHERE id > ? ORDER BY id ASC LIMIT 200',
          [cursor],
        );
        for (const row of rows) {
          cursor = String(row.id);
          publishChange(String(row.recursos).split(',').filter(Boolean), cursor);
        }
      } while (rows.length === 200);
    } catch (error) {
      console.error('[Sync] No se pudo recuperar el registro de cambios:', error.message);
    } finally {
      polling = false;
    }
  };

  const timer = setInterval(() => { void poll(); }, 1000);
  timer.unref?.();
  return timer;
}

module.exports = { initializeRealtime, publishChange };
