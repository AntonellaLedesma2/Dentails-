import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { TrackedFlatList } from '../../components/TrackedScroll';
import appointmentService from '../../services/appointmentService';
import { useAppUi } from '../../context/AppUiContext';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../constants/roles';
import { useDataRefresh } from '../../services/dataRefresh';
import { formatDate } from '../../utils/formatters';

function displayDate(value) {
  return formatDate(value);
}

export default function AppointmentRequestsScreen({ navigation }) {
  const { colors } = useAppUi();
  const { user } = useAuth();
  const isDentist = user?.rol === ROLES.ODONTOLOGO;
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [detailsTarget, setDetailsTarget] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try { setRequests(await appointmentService.getRequests()); }
    catch (err) { setError(err.response?.data?.message || 'No se pudieron cargar las solicitudes.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useDataRefresh('appointments', () => load());

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function resolveRequest(item, estado) {
    setBusyId(item.id);
    setError('');
    try {
      await appointmentService.changeEstado(item.id, estado);
      setRequests((current) => current.filter((request) => request.id !== item.id));
    } catch (err) { setError(err.response?.data?.message || 'No se pudo actualizar la solicitud.'); }
    finally { setBusyId(null); }
  }

  async function confirmReject() {
    if (!rejectTarget) return;
    const item = rejectTarget;
    setRejectTarget(null);
    await resolveRequest(item, 'cancelado');
  }

  function getRequestStatus(item) {
    if (!isDentist) return 'Pendiente';
    if (item.estado === 'confirmado') return 'Aceptada';
    if (item.estado === 'cancelado') return 'Rechazada';
    if (item.estado === 'realizado') return 'Realizada';
    if (item.estado === 'reprogramado') return 'Reprogramada';
    return 'Pendiente';
  }

  function getRequestSubtitle(item) {
    if (!isDentist) return `Solicita Dr/a. ${item.solicitante_nombre || item.odontologo_nombre}`;
    if (item.estado === 'confirmado') return 'Recepción aceptó esta cita';
    if (item.estado === 'cancelado') return 'Recepción rechazó esta solicitud';
    return 'Propuesta enviada a recepción';
  }

  function renderRequest({ item }) {
    const busy = busyId === item.id;
    return (
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.cardHeading}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.patient, { color: colors.text }]}>{item.paciente_nombre}</Text>
            <Text style={[styles.meta, { color: colors.muted }]}>{getRequestSubtitle(item)}</Text>
          </View>
          <Text accessibilityLabel={`Estado de la solicitud: ${getRequestStatus(item)}`} style={[styles.pending, isDentist && item.estado === 'confirmado' && styles.accepted, isDentist && item.estado === 'cancelado' && styles.rejected]}>{getRequestStatus(item)}</Text>
        </View>
        <Text style={[styles.detail, { color: colors.text }]}>{displayDate(item.fecha)} · {String(item.hora).slice(0, 5)} · {item.duracion_min} min</Text>
        {item.motivo ? <Text style={[styles.meta, { color: colors.muted }]}>Motivo: {item.motivo}</Text> : null}
        {!isDentist && <TouchableOpacity style={[styles.detailsButton, { borderColor: colors.border }]} onPress={() => setDetailsTarget(item)} accessibilityRole="button"><Text style={[styles.detailsButtonText, { color: colors.primary }]}>Ver detalles del paciente y la cita</Text></TouchableOpacity>}
        {isDentist && item.estado !== 'realizado' ? (
          <TouchableOpacity style={[styles.editButton, busy && styles.disabled]} disabled={busy} onPress={() => navigation.navigate('AppointmentForm', { mode: 'edit', appointmentId: item.id })} accessibilityRole="button">
            <Text style={styles.editText}>
              {item.estado === 'pendiente' ? 'Editar solicitud' : item.estado === 'cancelado' ? 'Editar y reenviar solicitud' : 'Modificar y reenviar'}
            </Text>
          </TouchableOpacity>
        ) : !isDentist ? (
          <View style={styles.actions}>
            <TouchableOpacity disabled={busy} style={[styles.rejectButton, busy && styles.disabled]} onPress={() => setRejectTarget(item)} accessibilityRole="button">
              <Text style={styles.rejectText}>{busy ? 'Procesando…' : 'Rechazar'}</Text>
            </TouchableOpacity>
            <TouchableOpacity disabled={busy} style={[styles.confirmButton, busy && styles.disabled]} onPress={() => resolveRequest(item, 'confirmado')} accessibilityRole="button">
              <Text style={styles.confirmText}>{busy ? 'Procesando…' : 'Confirmar cita'}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    );
  }

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View>;

  return (
    <>
    <TrackedFlatList
      style={[styles.list, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      data={requests}
      keyExtractor={(item) => String(item.id)}
      renderItem={renderRequest}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.primary} />}
      ListHeaderComponent={error ? <Text style={styles.error}>{error}</Text> : null}
      ListEmptyComponent={<View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={styles.emptyIcon}>◷</Text><Text style={[styles.emptyTitle, { color: colors.text }]}>{isDentist ? 'Todavía no enviaste solicitudes' : 'No hay solicitudes pendientes'}</Text><Text style={[styles.meta, { color: colors.muted }]}>{isDentist ? 'Tus propuestas y sus respuestas aparecerán aquí.' : 'Las nuevas citas propuestas por odontología aparecerán aquí.'}</Text></View>}
    />
    <Modal visible={Boolean(rejectTarget)} transparent animationType="fade" onRequestClose={() => setRejectTarget(null)}>
      <View style={styles.modalBackdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setRejectTarget(null)} accessibilityLabel="Cerrar confirmación" />
        <View style={[styles.confirmModal, { backgroundColor: colors.surface }]}>
          <Text style={[styles.modalTitle, { color: colors.text }]}>Rechazar solicitud</Text>
          <Text style={[styles.modalMessage, { color: colors.muted }]}>
            ¿Estás seguro de que querés rechazar la solicitud de cita de {rejectTarget?.paciente_nombre}?
          </Text>
          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.modalCancel} onPress={() => setRejectTarget(null)} accessibilityRole="button">
              <Text style={[styles.modalCancelText, { color: colors.text }]}>No, volver</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalReject} onPress={confirmReject} accessibilityRole="button">
              <Text style={styles.modalRejectText}>Sí, rechazar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
    <Modal visible={Boolean(detailsTarget)} transparent animationType="fade" onRequestClose={() => setDetailsTarget(null)}>
      <View style={styles.modalBackdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setDetailsTarget(null)} accessibilityLabel="Cerrar detalles" />
        <View style={[styles.detailsModal, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.detailsHeading}><Text style={[styles.modalTitle, { color: colors.text }]}>Detalles de la cita</Text><TouchableOpacity onPress={() => setDetailsTarget(null)} accessibilityLabel="Cerrar"><Text style={[styles.closeDetails, { color: colors.muted }]}>×</Text></TouchableOpacity></View>
          <Text style={[styles.detailsSection, { color: colors.primary }]}>PACIENTE</Text>
          <Text style={[styles.detailsText, { color: colors.text }]}>{detailsTarget?.paciente_nombre || 'Sin nombre'}</Text>
          <Text style={[styles.detailsMeta, { color: colors.muted }]}>DNI: {detailsTarget?.paciente_dni || 'No registrado'}</Text>
          <Text style={[styles.detailsMeta, { color: colors.muted }]}>Teléfono: {detailsTarget?.paciente_telefono || 'No registrado'}</Text>
          <Text style={[styles.detailsMeta, { color: colors.muted }]}>Correo: {detailsTarget?.paciente_correo || 'No registrado'}</Text>
          <Text style={[styles.detailsSection, { color: colors.primary }]}>CITA</Text>
          <Text style={[styles.detailsMeta, { color: colors.muted }]}>Odontólogo: {detailsTarget?.odontologo_nombre || detailsTarget?.solicitante_nombre || 'No registrado'}</Text>
          <Text style={[styles.detailsMeta, { color: colors.muted }]}>Fecha y hora: {detailsTarget ? `${displayDate(detailsTarget.fecha)} · ${String(detailsTarget.hora).slice(0, 5)}` : ''}</Text>
          <Text style={[styles.detailsMeta, { color: colors.muted }]}>Duración: {detailsTarget?.duracion_min || 30} minutos</Text>
          <Text style={[styles.detailsMeta, { color: colors.muted }]}>Motivo: {detailsTarget?.motivo || 'No especificado'}</Text>
          {detailsTarget?.notas ? <><Text style={[styles.detailsSection, { color: colors.primary }]}>NOTAS</Text><Text style={[styles.detailsMeta, { color: colors.text }]}>{detailsTarget.notas}</Text></> : null}
          <TouchableOpacity style={styles.closeDetailsButton} onPress={() => setDetailsTarget(null)} accessibilityRole="button"><Text style={styles.confirmText}>Cerrar</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 }, content: { padding: 16, paddingBottom: 32, flexGrow: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 16, borderWidth: 1, borderRadius: 14, marginBottom: 12, gap: 8 },
  cardHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, patient: { fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 13, lineHeight: 19 }, detail: { fontSize: 14, fontWeight: '600', textTransform: 'capitalize' },
  pending: { backgroundColor: '#FFF2D2', color: '#946200', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, fontSize: 11, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 }, rejectButton: { flex: 1, borderWidth: 1, borderColor: '#D64B55', borderRadius: 9, padding: 12, alignItems: 'center' }, rejectText: { color: '#C42D38', fontWeight: '700' },
  confirmButton: { flex: 1, backgroundColor: '#2458D3', borderRadius: 9, padding: 12, alignItems: 'center' }, confirmText: { color: '#FFFFFF', fontWeight: '700' }, disabled: { opacity: 0.55 },
  editButton: { borderWidth: 1, borderColor: '#2458D3', borderRadius: 9, padding: 12, alignItems: 'center', marginTop: 8 }, editText: { color: '#2458D3', fontWeight: '700' },
  detailsButton: { borderWidth: 1, borderRadius: 9, padding: 10, alignItems: 'center', marginTop: 4 }, detailsButtonText: { fontSize: 13, fontWeight: '700' },
  accepted: { backgroundColor: '#E7F7F0', color: '#17845D' }, rejected: { backgroundColor: '#FDE8E8', color: '#C42D38' },
  modalBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(15, 23, 42, 0.55)' },
  confirmModal: { width: '100%', maxWidth: 430, borderRadius: 16, padding: 22, gap: 12, elevation: 10 },
  modalTitle: { fontSize: 19, fontWeight: '800' }, modalMessage: { fontSize: 15, lineHeight: 22 },
  detailsModal: { width: '100%', maxWidth: 440, maxHeight: '88%', borderWidth: 1, borderRadius: 16, padding: 20, gap: 7, elevation: 10 },
  detailsHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 },
  closeDetails: { fontSize: 28, lineHeight: 30, paddingHorizontal: 5 },
  detailsSection: { fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 9 },
  detailsText: { fontSize: 15, fontWeight: '700' },
  detailsMeta: { fontSize: 13, lineHeight: 19 },
  closeDetailsButton: { alignSelf: 'flex-end', backgroundColor: '#2458D3', borderRadius: 9, paddingHorizontal: 18, paddingVertical: 10, marginTop: 10 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  modalCancel: { paddingVertical: 11, paddingHorizontal: 14, borderRadius: 9, borderWidth: 1, borderColor: '#D7DEE8' },
  modalCancelText: { fontSize: 14, fontWeight: '700' },
  modalReject: { backgroundColor: '#C42D38', paddingVertical: 11, paddingHorizontal: 14, borderRadius: 9 }, modalRejectText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  empty: { flex: 1, minHeight: 220, borderWidth: 1, borderRadius: 14, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 8 }, emptyIcon: { fontSize: 34, color: '#2458D3' }, emptyTitle: { fontSize: 17, fontWeight: '700', textAlign: 'center' }, error: { color: '#C42D38', marginBottom: 12 },
});
