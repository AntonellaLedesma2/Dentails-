require('dotenv').config();
require('./src/config/db'); // Inicia y verifica la conexión a la DB

const express = require('express');
const { createServer } = require('node:http');
const cors = require('cors');
const morgan = require('morgan');

const authRoutes            = require('./src/routes/auth.routes');
const usersRoutes           = require('./src/routes/users.routes');
const patientsRoutes        = require('./src/routes/patients.routes');
const appointmentsRoutes    = require('./src/routes/appointments.routes');
const treatmentsRoutes      = require('./src/routes/treatments.routes');
const treatmentCatalogRoutes = require('./src/routes/treatmentCatalog.routes');
const paymentsRoutes        = require('./src/routes/payments.routes');
const clinicalRecordsRoutes = require('./src/routes/clinicalRecords.routes');
const absenceRoutes         = require('./src/routes/absence.routes');
const syncRoutes            = require('./src/routes/sync.routes');
const { trackChanges }      = require('./src/utils/changeEvents');
const { initializeRealtime } = require('./src/utils/realtime');
const { errorHandler, notFound } = require('./src/middlewares/error.middleware');

const app  = express();
const PORT = process.env.PORT || 3000;

// ─── Middlewares globales ─────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));
app.use(trackChanges);

// ─── Rutas ────────────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    message: 'API DENTALIS funcionando',
    version: '1.0.0',
    endpoints: {
      auth:     '/api/auth',
      users:    '/api/users',
      patients: '/api/patients',
    },
  });
});

app.use('/api/auth',             authRoutes);
app.use('/api/users',            usersRoutes);
app.use('/api/patients',         patientsRoutes);
app.use('/api/appointments',     appointmentsRoutes);
app.use('/api/treatments',       treatmentsRoutes);
app.use('/api/treatment-catalog', treatmentCatalogRoutes);
app.use('/api/payments',         paymentsRoutes);
app.use('/api/clinical-records', clinicalRecordsRoutes);
app.use('/api/absence-requests', absenceRoutes);
app.use('/api/sync', syncRoutes);

// ─── Manejo de errores ────────────────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

// ─── Inicio del servidor ──────────────────────────────────────────────────────
const httpServer = createServer(app);
initializeRealtime(httpServer)
  .then(() => {
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
      console.log(`📝 Entorno: ${process.env.NODE_ENV || 'development'}`);
      console.log('🔄 Sincronización en tiempo real activa');
    });
  })
  .catch((error) => {
    console.error('❌ No se pudo iniciar la sincronización en tiempo real:', error.message);
    process.exit(1);
  });
