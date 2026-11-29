export {};
const AbsenceModel = require('../models/absence.model');
const { logActivity } = require('../utils/activityLogger');

async function getAbsences(req, res, next) {
  try {
    const odontologoId = req.user.rol === 'odontologo' ? req.user.id : null;
    const absences = await AbsenceModel.findAll(odontologoId);
    return res.status(200).json({ absences });
  } catch (err) { next(err); }
}

async function createAbsence(req, res, next) {
  try {
    const { fechaInicio, fechaFin, motivo } = req.body;
    if (fechaFin && fechaFin < fechaInicio) {
      return res.status(422).json({ error: true, message: 'La fecha final no puede ser anterior a la inicial.' });
    }

    const absenceId = await AbsenceModel.create({
      odontologoId: req.user.id,
      fechaInicio,
      fechaFin: fechaFin || null,
      motivo: motivo.trim(),
    });

    await logActivity({
      usuarioId: req.user.id,
      accion: 'NOTIFICAR_AUSENCIA',
      entidad: 'avisos_ausencia',
      entidadId: absenceId,
      descripcion: `Notificó ausencia desde ${fechaInicio}${fechaFin ? ` hasta ${fechaFin}` : ''}`,
      ip: req.ip,
    });

    return res.status(201).json({ message: 'Aviso de ausencia enviado a recepción y administración.', absenceId });
  } catch (err) { next(err); }
}

module.exports = { getAbsences, createAbsence };
