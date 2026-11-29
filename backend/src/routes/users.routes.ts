export {};
const express = require('express');
const { body } = require('express-validator');
const router = express.Router();

const { getUsers, getDentists, getUserById, createUser, updateUser, deleteUser, changePassword, getMe } = require('../controllers/users.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { validate } = require('../middlewares/validate.middleware');

// Todos los endpoints requieren autenticación
router.use(authenticate);

// GET /api/users/me  - perfil propio (cualquier rol)
router.get('/me', authorize('administrador', 'recepcion', 'odontologo'), getMe);

// PUT /api/users/me/password  - cambiar contraseña propia (cualquier rol)
router.put(
  '/me/password',
  authorize('administrador', 'recepcion', 'odontologo'),
  [
    body('currentPassword').notEmpty().withMessage('Contraseña actual requerida'),
    body('newPassword')
      .isLength({ min: 8 })
      .withMessage('La nueva contraseña debe tener al menos 8 caracteres'),
  ],
  validate,
  changePassword
);

// ─── Solo administrador ───────────────────────────────────────────────────────

// Selectores de agenda: solo expone nombre e ID de odontólogos activos.
router.get('/odontologos', authorize('administrador', 'recepcion', 'usuario'), getDentists);

// GET /api/users  - listar todos
router.get('/', authorize('administrador'), getUsers);

// GET /api/users/:id
router.get('/:id', authorize('administrador'), getUserById);

// POST /api/users  - crear usuario
router.post(
  '/',
  authorize('administrador'),
  [
    body('nombre').notEmpty().withMessage('Nombre requerido'),
    body('apellido').notEmpty().withMessage('Apellido requerido'),
    body('correo').isEmail().withMessage('Correo inválido'),
    body('password')
      .isLength({ min: 8 })
      .withMessage('La contraseña debe tener al menos 8 caracteres'),
    body('rol')
      .isIn(['administrador', 'recepcion', 'odontologo', 'usuario'])
      .withMessage('Rol inválido'),
  ],
  validate,
  createUser
);

// PATCH /api/users/:id  - editar rol o estado
router.patch(
  '/:id',
  authorize('administrador'),
  [
    body('rol')
      .optional()
      .isIn(['administrador', 'recepcion', 'odontologo', 'usuario'])
      .withMessage('Rol inválido'),
    body('estado')
      .optional()
      .isIn(['activo', 'inactivo'])
      .withMessage('Estado inválido'),
    body('disponibilidad')
      .optional()
      .isIn(['disponible', 'ausente', 'vacaciones'])
      .withMessage('Disponibilidad inválida'),
    body('disponibilidadHasta')
      .optional({ nullable: true })
      .isISO8601({ strict: true })
      .withMessage('La fecha de regreso debe tener formato AAAA-MM-DD'),
  ],
  validate,
  updateUser
);

router.delete('/:id', authorize('administrador'), deleteUser);

module.exports = router;
