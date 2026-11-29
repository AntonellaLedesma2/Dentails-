const express = require('express');
const { query } = require('express-validator');
const { authenticate } = require('../middlewares/auth.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { getLatestChangeId, getChangesAfter } = require('../utils/changeEvents');

const router = express.Router();
router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const cursor = await getLatestChangeId();
    return res.status(200).json({ cursor });
  } catch (error) {
    return next(error);
  }
});

router.get(
  '/changes',
  [query('after').isString().isInt({ min: 0 }).withMessage('Cursor inválido.')],
  validate,
  async (req, res, next) => {
    try {
      const changes = await getChangesAfter(req.query.after);
      const cursor = changes.length ? changes[changes.length - 1].id : String(req.query.after);
      return res.status(200).json({ changes, cursor });
    } catch (error) {
      return next(error);
    }
  }
);

module.exports = router;
