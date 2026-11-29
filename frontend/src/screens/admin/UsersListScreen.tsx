import React, { useEffect, useState, useCallback } from 'react';
import { TrackedFlatList } from '../../components/TrackedScroll';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Alert, ActivityIndicator, RefreshControl, TextInput, Modal,
} from 'react-native';
import userService from '../../services/userService';
import RoleBadge from '../../components/RoleBadge';
import StatusBadge from '../../components/StatusBadge';
import Button from '../../components/Button';
import Colors from '../../constants/colors';
import { useAuth } from '../../context/AuthContext';
import { useAppUi } from '../../context/AppUiContext';
import { useDataRefresh } from '../../services/dataRefresh';

export default function UsersListScreen({ navigation, roleFilter, hideCreate = false }) {
  const { user: currentUser } = useAuth();
  const { colors } = useAppUi();
  const [users, setUsers]         = useState([]);
  const [filtered, setFiltered]   = useState([]);
  const [search, setSearch]       = useState('');
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchUsers = useCallback(async () => {
    try {
      const data = await userService.getAll();
      const visible = roleFilter ? data.filter((item) => item.rol === roleFilter) : data;
      setUsers(visible);
      setFiltered(visible);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'No se pudo cargar la lista');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [roleFilter]);
  useDataRefresh('users', fetchUsers);

  useEffect(() => {
    const initialLoad = setTimeout(fetchUsers, 0);
    const unsub = navigation.addListener('focus', fetchUsers);
    return () => { clearTimeout(initialLoad); unsub(); };
  }, [fetchUsers, navigation]);

  function handleSearch(text) {
    setSearch(text);
    const q = text.toLowerCase();
    setFiltered(
      users.filter((u) =>
        u.nombre.toLowerCase().includes(q) ||
        u.apellido.toLowerCase().includes(q) ||
        u.correo.toLowerCase().includes(q)
      )
    );
  }

  async function toggleEstado(user) {
    const nuevo = user.estado === 'activo' ? 'inactivo' : 'activo';
    setStatusError('');
    setStatusTarget({ ...user, nextStatus: nuevo });
  }

  async function confirmStatusChange() {
    if (!statusTarget) return;
    setStatusLoading(true);
    setStatusError('');
    try {
      await userService.update(statusTarget.id, { estado: statusTarget.nextStatus });
      setStatusTarget(null);
      await fetchUsers();
    } catch (err) {
      setStatusError(err.response?.data?.message || 'No se pudo actualizar el estado del usuario.');
    } finally {
      setStatusLoading(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    setDeleteError('');
    try {
      await userService.delete(deleteTarget.id);
      setDeleteTarget(null);
      await fetchUsers();
    } catch (err) {
      setDeleteError(err.response?.data?.message || 'No se pudo eliminar el usuario.');
    } finally {
      setDeleteLoading(false);
    }
  }

  function renderUser({ item }) {
    return (
      <View style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }, item.estado === 'inactivo' && styles.rowInactive]}>
        {/* Avatar */}
        <View style={[styles.avatar, item.estado === 'inactivo' && styles.avatarInactive]}>
          <Text style={styles.avatarText}>{item.nombre[0]}{item.apellido[0]}</Text>
        </View>

        {/* Info */}
        <View style={styles.info}>
          <Text style={[styles.name, { color: colors.text }]}>{item.nombre} {item.apellido}</Text>
          <Text style={[styles.email, { color: colors.muted }]}>{item.correo}</Text>
          <View style={styles.badges}>
            <RoleBadge rol={item.rol} size="sm" />
            <StatusBadge status={item.estado} />
          </View>
        </View>

        {/* Acciones */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => navigation.navigate('EditUser', { userId: item.id })}
          >
            <Text style={styles.actionIcon}>✏️</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, item.estado === 'activo' ? styles.deactivateBtn : styles.activateBtn]}
            onPress={() => toggleEstado(item)}
            disabled={String(item.id) === String(currentUser?.id)}
            accessibilityState={{ disabled: String(item.id) === String(currentUser?.id) }}
          >
            <Text style={styles.actionIcon}>{item.estado === 'activo' ? '🚫' : '✅'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.deleteBtn]}
            onPress={() => { setDeleteError(''); setDeleteTarget(item); }}
            disabled={String(item.id) === String(currentUser?.id)}
            accessibilityRole="button"
            accessibilityLabel={`Eliminar a ${item.nombre} ${item.apellido}`}
            accessibilityState={{ disabled: String(item.id) === String(currentUser?.id) }}
          >
            <Text style={styles.actionIcon}>⌫</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Barra de búsqueda */}
      <View style={[styles.searchBar, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Buscar por nombre o correo..."
          placeholderTextColor={colors.muted}
          value={search}
          onChangeText={handleSearch}
        />
      </View>

      {/* Contador */}
      <Text style={[styles.counter, { color: colors.muted }]}>
        {filtered.length} {roleFilter === 'odontologo' ? (filtered.length === 1 ? 'odontólogo' : 'odontólogos') : (filtered.length === 1 ? 'usuario' : 'usuarios')}
      </Text>

      <TrackedFlatList
        data={filtered}
        keyExtractor={(u) => String(u.id)}
        renderItem={renderUser}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); fetchUsers(); }}
            tintColor={Colors.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>👥</Text>
          <Text style={[styles.emptyText, { color: colors.muted }]}>No se encontraron usuarios</Text>
          </View>
        }
      />

      {/* FAB */}
      {!hideCreate && <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('CreateUser')}
        accessibilityLabel="Crear nuevo usuario"
      >
        <Text style={styles.fabIcon}>+</Text>
      </TouchableOpacity>}

      <Modal visible={Boolean(statusTarget)} transparent animationType="fade" onRequestClose={() => !statusLoading && setStatusTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{statusTarget?.nextStatus === 'inactivo' ? 'Desactivar usuario' : 'Activar usuario'}</Text>
            <Text style={[styles.modalMessage, { color: colors.muted }]}>
              {statusTarget?.nextStatus === 'inactivo'
                ? `¿Querés desactivar a ${statusTarget?.nombre} ${statusTarget?.apellido}? Ya no podrá iniciar sesión, pero su historial quedará conservado.`
                : `¿Querés volver a activar a ${statusTarget?.nombre} ${statusTarget?.apellido}?`}
            </Text>
            {statusError ? <Text style={styles.modalError}>{statusError}</Text> : null}
            <View style={styles.modalActions}>
              <Button title="Volver" variant="outline" onPress={() => setStatusTarget(null)} disabled={statusLoading} style={styles.modalButton} />
              <Button title={statusTarget?.nextStatus === 'inactivo' ? 'Sí, desactivar' : 'Sí, activar'} onPress={confirmStatusChange} loading={statusLoading} style={styles.modalButton} />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(deleteTarget)} transparent animationType="fade" onRequestClose={() => !deleteLoading && setDeleteTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Eliminar usuario definitivamente</Text>
            <Text style={[styles.modalMessage, { color: colors.muted }]}>
              ¿Querés eliminar a {deleteTarget?.nombre} {deleteTarget?.apellido}? Esta acción no se puede deshacer. Si tiene turnos o historial clínico, el sistema bloqueará la eliminación para conservar esos registros; en ese caso podés desactivarlo.
            </Text>
            {deleteError ? <Text accessibilityRole="alert" style={styles.modalError}>{deleteError}</Text> : null}
            <View style={styles.modalActions}>
              <Button title="Cancelar" variant="outline" onPress={() => setDeleteTarget(null)} disabled={deleteLoading} style={styles.modalButton} />
              <Button title="Eliminar usuario" variant="danger" onPress={confirmDelete} loading={deleteLoading} style={styles.modalButton} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  centered:  { flex: 1, alignItems: 'center', justifyContent: 'center' },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    margin: 16,
    marginBottom: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
  searchIcon:  { fontSize: 16, marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, color: Colors.text.primary, paddingVertical: 10 },

  counter: {
    fontSize: 12,
    color: Colors.text.label,
    marginLeft: 16,
    marginBottom: 8,
    fontWeight: '500',
  },

  list: { paddingHorizontal: 16, paddingBottom: 90 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  rowInactive: { opacity: 0.55 },

  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarInactive: { backgroundColor: Colors.gray[100] },
  avatarText: { fontSize: 15, fontWeight: '700', color: Colors.primary },

  info:   { flex: 1, gap: 3 },
  name:   { fontSize: 14, fontWeight: '600', color: Colors.text.primary },
  email:  { fontSize: 12, color: Colors.text.secondary },
  badges: { flexDirection: 'row', gap: 6, marginTop: 4 },

  actions:      { flexDirection: 'row', gap: 6 },
  actionBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: Colors.gray[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  deactivateBtn: { backgroundColor: Colors.errorLight },
  activateBtn:   { backgroundColor: Colors.successLight },
  deleteBtn: { backgroundColor: Colors.errorLight },
  actionIcon: { fontSize: 15 },

  empty: { alignItems: 'center', paddingTop: 60 },
  emptyIcon: { fontSize: 40, marginBottom: 12 },
  emptyText: { fontSize: 14, color: Colors.text.secondary },

  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  fabIcon: { fontSize: 26, color: Colors.white, lineHeight: 30 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(8,15,28,0.56)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard: { width: '100%', maxWidth: 440, borderRadius: 18, borderWidth: 1, padding: 22 },
  modalTitle: { fontSize: 19, fontWeight: '800', marginBottom: 8 },
  modalMessage: { fontSize: 14, lineHeight: 21 },
  modalError: { color: '#C53E4B', fontSize: 13, marginTop: 12 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 20 },
  modalButton: { minWidth: 120 },
});
