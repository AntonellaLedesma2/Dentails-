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

async function updateAbsence(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(422).json({ error: true, message: 'Aviso de ausencia inválido.' });
    }

    const absence = await AbsenceModel.findById(id);
    if (!absence) return res.status(404).json({ error: true, message: 'Aviso de ausencia no encontrado.' });
    if (req.user.rol === 'odontologo' && Number(absence.odontologo_id) !== Number(req.user.id)) {
      return res.status(403).json({ error: true, message: 'Solo podés editar tus propios avisos de ausencia.' });
    }

    const { fechaInicio, fechaFin, motivo } = req.body;
    if (fechaFin && fechaFin < fechaInicio) {
      return res.status(422).json({ error: true, message: 'La fecha final no puede ser anterior a la inicial.' });
    }

    await AbsenceModel.update(id, { fechaInicio, fechaFin: fechaFin || null, motivo: motivo.trim() });
    await logActivity({
      usuarioId: req.user.id,
      accion: 'EDITAR_AUSENCIA',
      entidad: 'avisos_ausencia',
      entidadId: id,
      descripcion: `Actualizó el aviso de ausencia desde ${fechaInicio}${fechaFin ? ` hasta ${fechaFin}` : ''}`,
      ip: req.ip,
    });

    return res.status(200).json({ message: 'Aviso de ausencia actualizado correctamente.' });
  } catch (err) { next(err); }
}

async function reviewAbsence(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(422).json({ error: true, message: 'Aviso de ausencia inválido.' });
    const { estado, respuesta } = req.body;
    if (!['revision', 'aprobada', 'rechazada'].includes(estado)) return res.status(422).json({ error: true, message: 'Estado de revisión inválido.' });
    const absence = await AbsenceModel.findById(id);
    if (!absence) return res.status(404).json({ error: true, message: 'Aviso de ausencia no encontrado.' });
    await AbsenceModel.review(id, { estado, respuesta: String(respuesta || '').trim().slice(0, 500) });
    await logActivity({ usuarioId: req.user.id, accion: `AUSENCIA_${estado.toUpperCase()}`, entidad: 'avisos_ausencia', entidadId: id, ip: req.ip });
    return res.status(200).json({ message: 'Revisión de ausencia guardada.' });
  } catch (err) { next(err); }
}

module.exports = { getAbsences, createAbsence, updateAbsence, reviewAbsence };
