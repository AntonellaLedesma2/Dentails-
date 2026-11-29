export {};
const pool = require('../config/db');

const AbsenceModel = {
  async findAll(odontologoId = null) {
    const where = odontologoId ? 'WHERE a.odontologo_id = ?' : '';
    const params = odontologoId ? [odontologoId] : [];
    const [rows] = await pool.execute(
      `SELECT a.id, a.odontologo_id, a.fecha_inicio, a.fecha_fin, a.motivo, a.creado_en,
              u.nombre AS odontologo_nombre, u.apellido AS odontologo_apellido
       FROM avisos_ausencia a
       JOIN usuarios u ON u.id = a.odontologo_id
       ${where}
       ORDER BY a.fecha_inicio DESC, a.creado_en DESC
       LIMIT 200`,
      params
    );
    return rows;
  },

  async create({ odontologoId, fechaInicio, fechaFin, motivo }) {
    const [result] = await pool.execute(
      `INSERT INTO avisos_ausencia (odontologo_id, fecha_inicio, fecha_fin, motivo)
       VALUES (?, ?, ?, ?)`,
      [odontologoId, fechaInicio, fechaFin || null, motivo]
    );
    return result.insertId;
  },
};

module.exports = AbsenceModel;
