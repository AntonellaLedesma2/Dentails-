export {};
const pool = require('../config/db');

const UserModel = {
  /**
   * Busca un usuario por correo o username
   */
  async findByEmailOrUsername(identifier) {
    const [rows] = await pool.execute(
      `SELECT * FROM usuarios WHERE correo = ? OR username = ? LIMIT 1`,
      [identifier, identifier]
    );
    return rows[0] || null;
  },

  /**
   * Busca un usuario por ID
   */
  async findById(id) {
    const [rows] = await pool.execute(
      `SELECT id, nombre, apellido, correo, username, rol, estado, disponibilidad, disponibilidad_hasta, disponibilidad_motivo, two_fa_enabled, 
              google_id, facebook_id, github_id, creado_en
       FROM usuarios WHERE id = ? LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  },

  /**
   * Busca usuario por ID de proveedor OAuth
   */
  async findByOAuthId(provider, oauthId) {
    const column = `${provider}_id`;
    const [rows] = await pool.execute(
      `SELECT * FROM usuarios WHERE ${column} = ? LIMIT 1`,
      [oauthId]
    );
    return rows[0] || null;
  },

  /**
   * Lista todos los usuarios (sin password_hash)
   */
  async findAll() {
    const [rows] = await pool.execute(
      `SELECT id, nombre, apellido, correo, username, rol, estado, disponibilidad, disponibilidad_hasta, disponibilidad_motivo, 
              two_fa_enabled, creado_por, creado_en, actualizado_en
       FROM usuarios ORDER BY creado_en DESC`
    );
    return rows;
  },

  async findActiveDentists() {
    const [rows] = await pool.execute(
      `SELECT id, nombre, apellido, disponibilidad, disponibilidad_hasta, disponibilidad_motivo
       FROM usuarios
       WHERE rol = 'odontologo' AND estado = 'activo'
       ORDER BY apellido ASC, nombre ASC`
    );
    return rows;
  },

  async findDentistAvailability(id) {
    const [rows] = await pool.execute(
      `SELECT id, nombre, apellido, estado, disponibilidad, disponibilidad_hasta, disponibilidad_motivo
       FROM usuarios WHERE id = ? AND rol = 'odontologo' LIMIT 1`, [id]
    );
    return rows[0] || null;
  },

  /**
   * Crea un nuevo usuario
   */
  async create({ nombre, apellido, correo, username, passwordHash, rol, creadoPor }) {
    const [result] = await pool.execute(
      `INSERT INTO usuarios (nombre, apellido, correo, username, password_hash, rol, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [nombre, apellido, correo, username || null, passwordHash, rol, creadoPor || null]
    );
    return result.insertId;
  },

  async createPatientAccount({ nombre, apellido, correo, telefono, passwordHash }) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [userResult] = await connection.execute(
        `INSERT INTO usuarios (nombre, apellido, correo, password_hash, rol)
         VALUES (?, ?, ?, ?, 'usuario')`,
        [nombre, apellido, correo, passwordHash]
      );
      const userId = userResult.insertId;
      await connection.execute(
        `INSERT INTO pacientes (nombre, apellido, correo, telefono, usuario_id)
         VALUES (?, ?, ?, ?, ?)`,
        [nombre, apellido, correo, telefono || null, userId]
      );
      await connection.commit();
      return userId;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * Actualiza rol y/o estado de un usuario
   */
  async updateRolEstado(id, { rol, estado, disponibilidad, disponibilidadHasta, disponibilidadMotivo }) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [users] = await connection.execute(`SELECT id FROM usuarios WHERE id = ? FOR UPDATE`, [id]);
      if (!users.length) {
        await connection.rollback();
        return false;
      }
      if (disponibilidad !== undefined) {
        await connection.execute(
          `UPDATE usuarios SET rol = COALESCE(?, rol), estado = COALESCE(?, estado),
           disponibilidad = ?, disponibilidad_hasta = ?, disponibilidad_motivo = ? WHERE id = ?`,
          [rol || null, estado || null, disponibilidad, disponibilidadHasta || null, disponibilidadMotivo || null, id]
        );
      } else {
        await connection.execute(
          `UPDATE usuarios SET rol = COALESCE(?, rol), estado = COALESCE(?, estado) WHERE id = ?`,
          [rol || null, estado || null, id]
        );
      }
      if (estado) {
        await connection.execute(`UPDATE pacientes SET estado = ? WHERE usuario_id = ?`, [estado, id]);
      }
      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  async deleteById(id) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [users] = await connection.execute('SELECT id FROM usuarios WHERE id = ? FOR UPDATE', [id]);
      if (!users.length) {
        await connection.rollback();
        return false;
      }

      const [references] = await connection.execute(
        `SELECT
           (SELECT COUNT(*) FROM turnos WHERE odontologo_id = ?) +
           (SELECT COUNT(*) FROM consultas WHERE odontologo_id = ?) +
           (SELECT COUNT(*) FROM tratamientos WHERE odontologo_id = ?) +
           (SELECT COUNT(*) FROM avisos_ausencia WHERE odontologo_id = ?) AS total`,
        [id, id, id, id]
      );
      if (Number(references[0]?.total || 0) > 0) {
        const error = new Error('Este usuario tiene turnos, tratamientos, consultas o avisos vinculados. Desactivalo para conservar el historial.') as Error & { code: string };
        error.code = 'USER_HAS_HISTORY';
        throw error;
      }

      await connection.execute('DELETE FROM usuarios WHERE id = ?', [id]);
      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * Guarda el refresh token en la DB
   */
  async saveRefreshToken(id, token) {
    await pool.execute(`UPDATE usuarios SET refresh_token = ? WHERE id = ?`, [token, id]);
  },

  /**
   * Revoca el refresh token (logout)
   */
  async revokeRefreshToken(id) {
    await pool.execute(`UPDATE usuarios SET refresh_token = NULL WHERE id = ?`, [id]);
  },

  /**
   * Guarda el código 2FA y su expiración
   */
  async saveTwoFACode(id, code, expiresAt) {
    await pool.execute(
      `UPDATE usuarios SET two_fa_code = ?, two_fa_expires = ? WHERE id = ?`,
      [code, expiresAt, id]
    );
  },

  /**
   * Limpia el código 2FA tras verificación
   */
  async clearTwoFACode(id) {
    await pool.execute(
      `UPDATE usuarios SET two_fa_code = NULL, two_fa_expires = NULL WHERE id = ?`,
      [id]
    );
  },

  /**
   * Vincula un proveedor OAuth a un usuario existente
   */
  async linkOAuth(id, provider, oauthId) {
    const column = `${provider}_id`;
    await pool.execute(`UPDATE usuarios SET ${column} = ? WHERE id = ?`, [oauthId, id]);
  },

  /**
   * Actualiza contraseña
   */
  async updatePassword(id, passwordHash) {
    await pool.execute(`UPDATE usuarios SET password_hash = ? WHERE id = ?`, [passwordHash, id]);
  },
};

module.exports = UserModel;
