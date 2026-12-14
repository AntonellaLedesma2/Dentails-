export {};
const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const { getAbsences, createAbsence, updateAbsence, reviewAbsence } = require('../controllers/absence.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { validate } = require('../middlewares/validate.middleware');

router.use(authenticate);
router.get('/', authorize('administrador', 'recepcion', 'odontologo'), getAbsences);
router.post(
  '/',
  authorize('odontologo'),
  [
    body('fechaInicio').isString().matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Ingresá una fecha inicial válida.'),
    body('fechaFin').optional({ nullable: true, checkFalsy: true }).isString().matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Ingresá una fecha final válida.'),
    body('motivo').isString().trim().isLength({ min: 3, max: 160 }).withMessage('El motivo debe tener entre 3 y 160 caracteres.'),
  ],
  validate,
  createAbsence
);

router.put(
  '/:id',
  authorize('administrador', 'recepcion', 'odontologo'),
  [
    body('fechaInicio').isString().matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Ingresá una fecha inicial válida.'),
    body('fechaFin').optional({ nullable: true, checkFalsy: true }).isString().matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Ingresá una fecha final válida.'),
    body('motivo').isString().trim().isLength({ min: 3, max: 160 }).withMessage('El motivo debe tener entre 3 y 160 caracteres.'),
  ],
  validate,
  updateAbsence
);

router.patch('/:id/review', authorize('administrador', 'recepcion'), [
  body('estado').isIn(['revision', 'aprobada', 'rechazada']),
  body('respuesta').optional({ nullable: true }).isString().isLength({ max: 500 }),
], validate, reviewAbsence);

module.exports = router;
