export {};
const pool = require('../config/db');

const AbsenceModel = {
  async findById(id) {
    const [rows] = await pool.execute(
      'SELECT id, odontologo_id, fecha_inicio, fecha_fin, motivo, estado, respuesta FROM avisos_ausencia WHERE id = ? LIMIT 1',
      [id]
    );
    return rows[0] || null;
  },

  async findAll(odontologoId = null) {
    const where = odontologoId ? 'WHERE a.odontologo_id = ?' : '';
    const params = odontologoId ? [odontologoId] : [];
    const [rows] = await pool.execute(
      `SELECT a.id, a.odontologo_id, a.fecha_inicio, a.fecha_fin, a.motivo, a.creado_en, a.estado, a.respuesta,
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

  async update(id, { fechaInicio, fechaFin, motivo }) {
    await pool.execute(
      `UPDATE avisos_ausencia
       SET fecha_inicio = ?, fecha_fin = ?, motivo = ?
       WHERE id = ?`,
      [fechaInicio, fechaFin || null, motivo, id]
    );
  },

  async review(id, { estado, respuesta }) {
    await pool.execute('UPDATE avisos_ausencia SET estado = ?, respuesta = ? WHERE id = ?', [estado, respuesta || null, id]);
  },
};

module.exports = AbsenceModel;
