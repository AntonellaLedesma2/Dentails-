export {};
const bcrypt = require('bcryptjs');
const UserModel = require('../models/user.model');
const { logActivity } = require('../utils/activityLogger');

// ─── Listar usuarios ─────────────────────────────────────────────────────────

async function getUsers(req, res, next) {
  try {
    const users = await UserModel.findAll();
    return res.status(200).json({ users });
  } catch (err) {
    next(err);
  }
}

async function getDentists(req, res, next) {
  try {
    const odontologos = await UserModel.findActiveDentists();
    return res.status(200).json({ odontologos });
  } catch (err) {
    next(err);
  }
}

// ─── Obtener usuario por ID ──────────────────────────────────────────────────

async function getUserById(req, res, next) {
  try {
    const user = await UserModel.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: true, message: 'Usuario no encontrado' });
    }
    return res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
}

// ─── Crear usuario (solo admin) ──────────────────────────────────────────────

async function createUser(req, res, next) {
  try {
    const { username, password, rol } = req.body;
    const nombre = req.body.nombre.trim();
    const apellido = req.body.apellido.trim();
    const correo = req.body.correo.trim().toLowerCase();

    // Verificar que el correo no esté en uso
    const existing = await UserModel.findByEmailOrUsername(correo);
    if (existing) {
      return res.status(409).json({ error: true, message: 'El correo ya está registrado' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newId = rol === 'usuario'
      ? await UserModel.createPatientAccount({ nombre, apellido, correo, passwordHash })
      : await UserModel.create({
          nombre,
          apellido,
          correo,
          username: username || null,
          passwordHash,
          rol,
          creadoPor: req.user.id,
        });

    await logActivity({
      usuarioId: req.user.id,
      accion: 'CREAR_USUARIO',
      entidad: 'usuarios',
      entidadId: newId,
      descripcion: `Creó usuario ${correo} con rol ${rol}`,
      ip: req.ip,
    });

    return res.status(201).json({
      message: 'Usuario creado correctamente',
      userId: newId,
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: true, message: 'El correo ya está registrado' });
    }
    if (err.code === 'ER_BAD_FIELD_ERROR' && /usuario_id/i.test(err.message || '')) {
      return res.status(503).json({
        error: true,
        message: 'La base de datos todavía no está preparada para crear pacientes. Ejecutá backend/src/config/migrations/004_public_patient_accounts.sql en la base dentalis y volvé a intentar.',
      });
    }
    next(err);
  }
}

// ─── Editar rol o estado (solo admin) ────────────────────────────────────────

async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const { rol, estado, disponibilidad, disponibilidadHasta, disponibilidadMotivo } = req.body;

    // No permitir que el admin se modifique a sí mismo aquí
    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ error: true, message: 'No podés modificar tu propia cuenta desde aquí' });
    }

    if (disponibilidad !== undefined && !['disponible', 'ausente', 'vacaciones'].includes(disponibilidad)) {
      return res.status(422).json({ error: true, message: 'Disponibilidad inválida' });
    }
    if (disponibilidadHasta && !/^\d{4}-\d{2}-\d{2}$/.test(disponibilidadHasta)) {
      return res.status(422).json({ error: true, message: 'La fecha de regreso debe tener formato AAAA-MM-DD' });
    }
    const updated = await UserModel.updateRolEstado(id, { rol, estado, disponibilidad, disponibilidadHasta, disponibilidadMotivo });

    if (!updated) {
      return res.status(404).json({ error: true, message: 'Usuario no encontrado' });
    }

    await logActivity({
      usuarioId: req.user.id,
      accion: 'EDITAR_USUARIO',
      entidad: 'usuarios',
      entidadId: parseInt(id),
      descripcion: `Actualizó rol=${rol ?? '-'} estado=${estado ?? '-'}`,
      ip: req.ip,
    });

    return res.status(200).json({ message: 'Usuario actualizado correctamente' });
  } catch (err) {
    next(err);
  }
}

async function deleteUser(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(422).json({ error: true, message: 'Identificador de usuario inválido.' });
    }
    if (id === Number(req.user.id)) {
      return res.status(400).json({ error: true, message: 'No podés eliminar tu propia cuenta.' });
    }

    const deleted = await UserModel.deleteById(id);
    if (!deleted) return res.status(404).json({ error: true, message: 'Usuario no encontrado.' });

    await logActivity({
      usuarioId: req.user.id,
      accion: 'ELIMINAR_USUARIO',
      entidad: 'usuarios',
      entidadId: id,
      ip: req.ip,
    });
    return res.status(200).json({ message: 'Usuario eliminado correctamente.' });
  } catch (err) {
    if (err.code === 'USER_HAS_HISTORY') {
      return res.status(409).json({ error: true, message: err.message });
    }
    next(err);
  }
}

// ─── Cambiar contraseña propia ───────────────────────────────────────────────

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;

    const [rows] = await require('../config/db').execute(
      `SELECT password_hash FROM usuarios WHERE id = ?`,
      [req.user.id]
    );
    const record = rows[0];

    const match = await bcrypt.compare(currentPassword, record.password_hash);
    if (!match) {
      return res.status(400).json({ error: true, message: 'La contraseña actual es incorrecta' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await UserModel.updatePassword(req.user.id, newHash);

    await logActivity({
      usuarioId: req.user.id,
      accion: 'CAMBIAR_CONTRASEÑA',
      ip: req.ip,
    });

    return res.status(200).json({ message: 'Contraseña actualizada correctamente' });
  } catch (err) {
    next(err);
  }
}

// ─── Mi perfil ───────────────────────────────────────────────────────────────

async function getMe(req, res, next) {
  try {
    const user = await UserModel.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: true, message: 'Usuario no encontrado' });
    }
    return res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
}

module.exports = { getUsers, getDentists, getUserById, createUser, updateUser, deleteUser, changePassword, getMe };
