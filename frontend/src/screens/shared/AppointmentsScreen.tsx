import React, { useEffect, useState, useCallback } from 'react';
import { TrackedScrollView, TrackedFlatList } from '../../components/TrackedScroll';
import {
  View, Text, StyleSheet, TouchableOpacity, useWindowDimensions,
  Alert, ActivityIndicator, RefreshControl, Modal, TextInput,
} from 'react-native';
import appointmentService from '../../services/appointmentService';
import StatusBadge from '../../components/StatusBadge';
import Colors from '../../constants/colors';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../constants/roles';
import { useAppUi } from '../../context/AppUiContext';
import Button from '../../components/Button';
import { useDataRefresh } from '../../services/dataRefresh';
import { dateInputToIso, formatDate } from '../../utils/formatters';

// Días de la semana para el selector de fecha
function buildWeekDays() {
  const days = [];
  const today = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    days.push({
      label: d.toLocaleDateString('es-AR', { weekday: 'short' }),
      date:  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      day:   d.getDate(),
    });
  }
  return days;
}

function formatHora(hora) {
  return hora ? hora.substring(0, 5) : '';
}

function buildMonthGrid(monthDate) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const total = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: Math.ceil((offset + total) / 7) * 7 }, (_, i) => {
    const day = i - offset + 1;
    if (day < 1 || day > total) return null;
    return { day, date: `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
  });
}

export default function AppointmentsScreen({ navigation }) {
  const { user } = useAuth();
  const { colors } = useAppUi();
  const { width } = useWindowDimensions();
  const showBoard = width >= 1050 && user?.rol !== ROLES.ODONTOLOGO;
  const canCreate = user?.rol === ROLES.ADMINISTRADOR || user?.rol === ROLES.RECEPCION;
  const canRequest = user?.rol === ROLES.ODONTOLOGO;

  const weekDays  = buildWeekDays();
  const todayStr  = weekDays[0].date;

  const [selectedDate, setSelectedDate]   = useState(todayStr);
  const [appointments, setAppointments]   = useState([]);
  const [loading, setLoading]             = useState(true);
  const [refreshing, setRefreshing]       = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [dateText, setDateText] = useState(formatDate(todayStr));
  const [dateError, setDateError] = useState('');
  const [detailsTarget, setDetailsTarget] = useState(null);
  const selectDate = (date) => { setSelectedDate(date); setDateText(formatDate(date)); setDateError(''); };

  const doctorColumns = [...new Map(appointments.map((item) => [String(item.odontologo_id), {
    id: item.odontologo_id,
    name: item.odontologo_nombre || 'Odontólogo',
  }])).values()].map((doctor) => ({
    ...doctor,
    appointments: appointments.filter((item) => String(item.odontologo_id) === String(doctor.id)),
  }));

  const fetchAppointments = useCallback(async (date = selectedDate) => {
    try {
      const data = await appointmentService.getAll({ fecha: date });
      setAppointments(data);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'No se pudo cargar la agenda');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedDate]);
  useDataRefresh('appointments', () => fetchAppointments());

  useEffect(() => {
    const initialLoad = setTimeout(() => fetchAppointments(selectedDate), 0);
    return () => clearTimeout(initialLoad);
  }, [fetchAppointments, selectedDate]);

  useEffect(() => {
    // React Navigation passes a focus event to listeners. Do not pass that
    // event object as the date argument expected by fetchAppointments.
    const unsub = navigation.addListener('focus', () => { void fetchAppointments(selectedDate); });
    return unsub;
  }, [navigation, fetchAppointments, selectedDate]);

  async function handleCancel() {
    if (!cancelTarget) return;
    setCancelLoading(true);
    setCancelError('');
    try {
      await appointmentService.cancel(cancelTarget.id);
      setCancelTarget(null);
      fetchAppointments(selectedDate);
    } catch (err) {
      setCancelError(err.response?.data?.message || 'No se pudo cancelar el turno.');
    } finally {
      setCancelLoading(false);
    }
  }

  const canManageAppointment = (item) => (user?.rol === ROLES.ADMINISTRADOR || (user?.rol === ROLES.ODONTOLOGO && Number(item.odontologo_id) === Number(user.id))) && ['pendiente', 'confirmado', 'reprogramado'].includes(item.estado);

  function renderAppointment({ item }) {
    const isOwnAppt = user?.rol === ROLES.ODONTOLOGO;

    return (
      <View style={styles.card}>
        {/* Hora y duración */}
        <View style={styles.timeCol}>
          <Text style={styles.hora}>{formatHora(item.hora)}</Text>
          <Text style={styles.duracion}>{item.duracion_min}m</Text>
        </View>

        {/* Info */}
        <TouchableOpacity style={styles.infoCol} activeOpacity={0.75} onPress={() => setDetailsTarget(item)} accessibilityRole="button" accessibilityLabel={`Ver detalles del turno de ${item.paciente_nombre}`}>
          <Text style={styles.patientName}>{item.paciente_nombre}</Text>
          {item.motivo && <Text style={styles.motivo}>{item.motivo}</Text>}
          {!isOwnAppt && (
            <Text style={styles.odontologo}>🦷 {item.odontologo_nombre}</Text>
          )}
          <StatusBadge status={isOwnAppt && Number(item.creado_por) === Number(user?.id) && item.estado === 'confirmado' ? 'aceptada' : isOwnAppt && Number(item.creado_por) === Number(user?.id) && item.estado === 'cancelado' ? 'rechazada' : item.estado} />
        </TouchableOpacity>

        {/* Acciones rápidas */}
        {canCreate && item.estado === 'pendiente' && (
          <View style={styles.actionsCol}>
            <TouchableOpacity
              style={[styles.actionBtn, styles.confirmBtn]}
              onPress={async () => {
                try {
                  await appointmentService.changeEstado(item.id, 'confirmado');
                  fetchAppointments(selectedDate);
                } catch {}
              }}
            >
              <Text style={styles.actionBtnText}>✓</Text>
            </TouchableOpacity>
          </View>
        )}
        {canManageAppointment(item) && user?.rol !== ROLES.ODONTOLOGO && (
          <View style={styles.actionsCol}>
            <TouchableOpacity style={[styles.actionBtn, styles.editBtn]} onPress={() => navigation.navigate('AppointmentForm', { mode: 'edit', appointmentId: item.id })} accessibilityLabel="Editar turno">
              <Text style={styles.actionBtnText}>✎</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, styles.cancelBtn]} onPress={() => { setCancelError(''); setCancelTarget(item); }} accessibilityLabel="Cancelar turno">
              <Text style={styles.actionBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
        )}
        {user?.rol === ROLES.ODONTOLOGO && item.estado === 'confirmado' && (
          <TouchableOpacity
            style={[styles.actionBtn, styles.doneBtn]}
            onPress={async () => {
              try {
                await appointmentService.changeEstado(item.id, 'realizado');
                fetchAppointments(selectedDate);
              } catch {}
            }}
          >
            <Text style={styles.actionBtnText}>✓</Text>
          </TouchableOpacity>
        )}
        {user?.rol === ROLES.ODONTOLOGO && canManageAppointment(item) && <TouchableOpacity style={[styles.actionBtn, styles.cancelBtn]} onPress={() => { setCancelError(''); setCancelTarget(item); }} accessibilityLabel={item.estado === 'pendiente' ? 'Rechazar turno' : 'Cancelar turno'}><Text style={styles.actionBtnText}>✕</Text></TouchableOpacity>}
      </View>
    );
  }

  function renderBoardAppointment(item) {
    const stateColor = item.estado === 'confirmado' ? '#21845F' : item.estado === 'cancelado' ? '#C96870' : '#B67A1A';
    return (
      <TouchableOpacity key={item.id} style={[styles.boardAppointment, item.estado === 'realizado' && styles.boardDone]} activeOpacity={0.8}
        onPress={canCreate ? () => navigation.navigate('AppointmentForm', { mode: 'edit', appointmentId: item.id }) : () => navigation.navigate('PatientDetail', { patientId: item.paciente_id })}>
        <View style={styles.boardTime}><Text style={styles.boardTimeText}>{formatHora(item.hora)}</Text></View>
        <Text style={styles.boardPatient} numberOfLines={1}>{item.paciente_nombre}</Text>
        <Text style={styles.boardReason} numberOfLines={2}>{item.motivo || 'Consulta odontológica'}</Text>
        <View style={styles.boardFoot}><Text style={[styles.boardStatus, { color: stateColor }]}>{item.estado}</Text><Text style={styles.boardDuration}>{item.duracion_min} min</Text></View>
        {canCreate && <View style={styles.boardActions}>
          {item.estado === 'pendiente' && <TouchableOpacity style={styles.boardConfirm} onPress={async () => { try { await appointmentService.changeEstado(item.id, 'confirmado'); fetchAppointments(selectedDate); } catch (err) { Alert.alert('Error', err.response?.data?.message || 'No se pudo confirmar el turno'); } }}><Text style={styles.boardConfirmText}>Confirmar</Text></TouchableOpacity>}
          {canManageAppointment(item) && <TouchableOpacity style={styles.boardEdit} onPress={() => navigation.navigate('AppointmentForm', { mode: 'edit', appointmentId: item.id })}><Text style={styles.boardEditText}>Editar</Text></TouchableOpacity>}
          {canManageAppointment(item) && <TouchableOpacity style={styles.boardCancel} onPress={() => { setCancelError(''); setCancelTarget(item); }}><Text style={styles.boardCancelText}>Cancelar</Text></TouchableOpacity>}
        </View>}
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.container}>

      <View style={styles.datePickerRow}>
        <TextInput value={dateText} onChangeText={setDateText} onSubmitEditing={() => { const iso = dateInputToIso(dateText); if (iso) { selectDate(iso); setLoading(true); } else setDateError('Usá el formato DD/MM/AAAA.'); }} onBlur={() => { const iso = dateInputToIso(dateText); if (iso) { selectDate(iso); setLoading(true); } }} placeholder="DD/MM/AAAA" keyboardType="numbers-and-punctuation" style={[styles.dateInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]} accessibilityLabel="Fecha de agenda" />
        <TouchableOpacity style={[styles.calendarToggle, { borderColor: colors.border, backgroundColor: colors.surface }]} onPress={() => setCalendarVisible(true)} accessibilityRole="button" accessibilityLabel="Elegir fecha en calendario"><Text style={styles.calendarToggleText}>▦</Text></TouchableOpacity>
      </View>
      {dateError ? <Text style={styles.dateError}>{dateError}</Text> : null}

      {/* Selector de días */}
      <View style={styles.weekStrip}>
        {weekDays.map((d) => (
          <TouchableOpacity
            key={d.date}
            style={[styles.dayBtn, selectedDate === d.date && styles.dayBtnActive]}
            onPress={() => { if (selectedDate !== d.date) setLoading(true); selectDate(d.date); }}
          >
            <Text style={[styles.dayLabel, selectedDate === d.date && styles.dayLabelActive]}>
              {d.label}
            </Text>
            <Text style={[styles.dayNum, selectedDate === d.date && styles.dayNumActive]}>
              {d.day}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Fecha seleccionada */}
      <Text style={styles.dateHeader}>
        {formatDate(selectedDate)}
      </Text>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : showBoard ? (
        <TrackedScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.board}>
          {doctorColumns.length ? doctorColumns.map((doctor) => (
            <View key={doctor.id} style={styles.doctorColumn}>
              <View style={styles.doctorColumnHeader}><View style={styles.doctorAvatar}><Text style={styles.doctorAvatarText}>{doctor.name[0]}</Text></View><View style={{ flex: 1 }}><Text style={styles.doctorColumnName} numberOfLines={1}>Dr/a. {doctor.name}</Text><Text style={styles.doctorColumnMeta}>{doctor.appointments.length} turnos</Text></View></View>
              {doctor.appointments.map(renderBoardAppointment)}
              {!doctor.appointments.length && <Text style={styles.boardEmpty}>Agenda libre</Text>}
            </View>
          )) : <View style={styles.empty}><Text style={styles.emptyIcon}>📅</Text><Text style={styles.emptyTitle}>Sin turnos para este día</Text></View>}
        </TrackedScrollView>
      ) : (
        <TrackedFlatList
          data={appointments}
          keyExtractor={(a) => String(a.id)}
          renderItem={renderAppointment}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); fetchAppointments(selectedDate); }}
              tintColor={Colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>📅</Text>
              <Text style={styles.emptyTitle}>Sin turnos para este día</Text>
              {canCreate && (
                <Text style={styles.emptyHint}>Tocá el botón + para agregar un turno</Text>
              )}
            </View>
          }
        />
      )}

      {(canCreate || canRequest) && (
        <TouchableOpacity
          style={styles.fab}
          onPress={() => navigation.navigate('AppointmentForm', { mode: 'create', fecha: selectedDate })}
          accessibilityLabel={canRequest ? 'Solicitar turno' : 'Nuevo turno'}
        >
          <Text style={styles.fabIcon}>{canRequest ? '＋' : '+'}</Text>
        </TouchableOpacity>
      )}

      <Modal visible={Boolean(cancelTarget)} transparent animationType="fade" onRequestClose={() => !cancelLoading && setCancelTarget(null)}>
        <View style={styles.modalOverlay}>
        <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Cancelar turno</Text>
            <Text style={[styles.modalMessage, { color: colors.muted }]}>{cancelTarget?.estado === 'pendiente' ? `¿Querés rechazar el turno solicitado por ${cancelTarget?.paciente_nombre}?` : `¿Querés cancelar el turno de ${cancelTarget?.paciente_nombre}?`} Esta acción quedará registrada en el historial.</Text>
            {cancelError ? <Text style={styles.modalError}>{cancelError}</Text> : null}
            <View style={styles.modalActions}>
              <Button title="Volver" variant="outline" onPress={() => setCancelTarget(null)} disabled={cancelLoading} style={styles.modalButton} />
              <Button title={cancelTarget?.estado === 'pendiente' ? 'Sí, rechazar' : 'Sí, cancelar'} onPress={handleCancel} loading={cancelLoading} style={styles.modalButton} />
            </View>
          </View>
        </View>
      </Modal>
      <Modal visible={Boolean(detailsTarget)} transparent animationType="fade" onRequestClose={() => setDetailsTarget(null)}>
        <View style={styles.modalOverlay}><TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setDetailsTarget(null)} accessibilityLabel="Cerrar detalles" /><View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.detailsHeading}><Text style={[styles.modalTitle, { color: colors.text }]}>Detalles del turno</Text><TouchableOpacity onPress={() => setDetailsTarget(null)}><Text style={[styles.closeDetails, { color: colors.muted }]}>×</Text></TouchableOpacity></View>
          <Text style={[styles.detailsSection, { color: colors.primary }]}>PACIENTE</Text><Text style={[styles.detailsText, { color: colors.text }]}>{detailsTarget?.paciente_nombre || 'Sin nombre'}</Text><Text style={[styles.detailsMeta, { color: colors.muted }]}>Teléfono: {detailsTarget?.paciente_telefono || 'No registrado'}</Text>
          <Text style={[styles.detailsSection, { color: colors.primary }]}>TURNO</Text><Text style={[styles.detailsMeta, { color: colors.muted }]}>Odontólogo: {detailsTarget?.odontologo_nombre || 'No registrado'}</Text><Text style={[styles.detailsMeta, { color: colors.muted }]}>Fecha: {detailsTarget ? formatDate(detailsTarget.fecha) : ''}</Text><Text style={[styles.detailsMeta, { color: colors.muted }]}>Hora: {detailsTarget ? formatHora(detailsTarget.hora) : ''}</Text><Text style={[styles.detailsMeta, { color: colors.muted }]}>Duración: {detailsTarget?.duracion_min || 30} minutos</Text><Text style={[styles.detailsMeta, { color: colors.muted }]}>Estado: {detailsTarget?.estado || ''}</Text><Text style={[styles.detailsMeta, { color: colors.muted }]}>Motivo: {detailsTarget?.motivo || 'No especificado'}</Text>{detailsTarget?.notas ? <Text style={[styles.detailsMeta, { color: colors.muted }]}>Notas: {detailsTarget.notas}</Text> : null}
          <View style={styles.detailsActions}>{canManageAppointment(detailsTarget || {}) && <TouchableOpacity style={styles.detailsEditButton} onPress={() => { const target = detailsTarget; setDetailsTarget(null); navigation.navigate('AppointmentForm', { mode: 'edit', appointmentId: target.id }); }} accessibilityRole="button"><Text style={styles.detailsEditText}>Editar turno</Text></TouchableOpacity>}<TouchableOpacity style={[styles.detailsEditButton, styles.detailsCloseButton]} onPress={() => setDetailsTarget(null)} accessibilityRole="button"><Text style={[styles.detailsEditText, { color: colors.text }]}>Cerrar</Text></TouchableOpacity></View>
        </View></View>
      </Modal>
      <Modal visible={calendarVisible} transparent animationType="slide" onRequestClose={() => setCalendarVisible(false)}>
        <View style={styles.calendarOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setCalendarVisible(false)} accessibilityLabel="Cerrar calendario" />
          <View style={[styles.calendarCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.calendarModalHeader}><Text style={[styles.calendarModalTitle, { color: colors.text }]}>Agenda · próximos dos meses</Text><TouchableOpacity onPress={() => setCalendarVisible(false)}><Text style={[styles.calendarModalClose, { color: colors.muted }]}>×</Text></TouchableOpacity></View>
            <TrackedScrollView contentContainerStyle={styles.monthsContent}>
              {[0, 1].map((offset) => {
                const month = new Date(new Date().getFullYear(), new Date().getMonth() + offset, 1);
                const grid = buildMonthGrid(month);
                return <View key={`${month.getFullYear()}-${month.getMonth()}`} style={styles.monthBlock}>
                  <Text style={[styles.monthTitle, { color: colors.text }]}>{month.toLocaleDateString('es', { month: 'long', year: 'numeric' })}</Text>
                  <View style={styles.monthGrid}>{['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((label, i) => <Text key={`w${i}`} style={[styles.monthWeekday, { color: colors.muted }]}>{label}</Text>)}
                    {grid.map((cell, i) => cell ? <TouchableOpacity key={cell.date} onPress={() => { selectDate(cell.date); setLoading(true); setCalendarVisible(false); }} style={[styles.monthDay, selectedDate === cell.date && styles.monthDayActive]}><Text style={[styles.monthDayText, { color: selectedDate === cell.date ? '#FFFFFF' : colors.text }]}>{cell.day}</Text></TouchableOpacity> : <View key={`blank${i}`} style={styles.monthDay} />)}
                  </View>
                </View>;
              })}
            </TrackedScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  centered:  { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },

  weekStrip: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 4,
  },
  datePickerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 14, marginTop: 10, marginBottom: 4 },
  dateInput: { height: 40, flex: 1, maxWidth: 240, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 14 },
  calendarToggle: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9, borderWidth: 1 },
  calendarToggleText: { color: Colors.primary, fontSize: 12, fontWeight: '700' },
  dateError: { color: '#C42D38', fontSize: 12, marginLeft: 16, marginBottom: 4 },
  detailsHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, closeDetails: { fontSize: 28 }, detailsSection: { fontSize: 11, fontWeight: '800', marginTop: 10 }, detailsText: { fontSize: 16, fontWeight: '700' }, detailsMeta: { fontSize: 14, lineHeight: 20 }, detailsActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 }, detailsEditButton: { backgroundColor: Colors.primary, borderRadius: 9, paddingHorizontal: 16, paddingVertical: 10 }, detailsEditText: { color: '#FFFFFF', fontWeight: '700' }, detailsCloseButton: { backgroundColor: 'transparent', borderWidth: 1, borderColor: Colors.border },
  calendarOverlay: { flex: 1, backgroundColor: 'rgba(8,15,28,0.55)', justifyContent: 'center', padding: 16 },
  calendarCard: { maxHeight: '90%', width: '100%', maxWidth: 520, alignSelf: 'center', borderWidth: 1, borderRadius: 18, padding: 16 },
  calendarModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  calendarModalTitle: { fontSize: 17, fontWeight: '800' },
  calendarModalClose: { fontSize: 28, lineHeight: 30, paddingHorizontal: 6 },
  monthsContent: { paddingBottom: 8 },
  monthBlock: { marginBottom: 20 },
  monthTitle: { fontSize: 15, fontWeight: '700', textTransform: 'capitalize', marginBottom: 8 },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  monthWeekday: { width: '14.2857%', textAlign: 'center', fontSize: 11, fontWeight: '700', paddingVertical: 7 },
  monthDay: { width: '14.2857%', height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19 },
  monthDayActive: { backgroundColor: Colors.primary },
  monthDayText: { fontSize: 13, fontWeight: '600' },
  dayBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 10,
  },
  dayBtnActive: { backgroundColor: Colors.primary },
  dayLabel:     { fontSize: 11, color: Colors.text.secondary, fontWeight: '500' },
  dayLabelActive: { color: Colors.white },
  dayNum:       { fontSize: 16, fontWeight: '700', color: Colors.text.primary, marginTop: 2 },
  dayNumActive: { color: Colors.white },

  dateHeader: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text.secondary,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },

  list: { paddingHorizontal: 16, paddingBottom: 90 },
  board: { paddingHorizontal: 14, paddingBottom: 30, gap: 12, alignItems: 'flex-start' },
  doctorColumn: { width: 245, minHeight: 370, backgroundColor: '#EDF2F9', borderRadius: 12, padding: 9 },
  doctorColumnHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6, paddingBottom: 10 },
  doctorAvatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#DFE9FA', justifyContent: 'center', alignItems: 'center' },
  doctorAvatarText: { color: '#3569D3', fontSize: 11, fontWeight: '800' }, doctorColumnName: { color: '#36455F', fontSize: 10, fontWeight: '800' }, doctorColumnMeta: { color: '#8B98AC', fontSize: 8, marginTop: 3 },
  boardAppointment: { backgroundColor: '#FFFFFF', borderRadius: 9, padding: 11, marginBottom: 8, borderLeftWidth: 3, borderLeftColor: '#4A78D4', borderWidth: 1, borderColor: '#E6EBF3' },
  boardDone: { borderLeftColor: '#28A478' }, boardTime: { alignSelf: 'flex-start', backgroundColor: '#EDF3FE', borderRadius: 5, paddingHorizontal: 7, paddingVertical: 4, marginBottom: 7 }, boardTimeText: { color: '#3D6BCB', fontSize: 9, fontWeight: '800' },
  boardPatient: { color: '#394962', fontSize: 10, fontWeight: '800' }, boardReason: { color: '#8794A8', fontSize: 8, lineHeight: 12, marginTop: 4 }, boardFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }, boardStatus: { fontSize: 8, fontWeight: '800', textTransform: 'capitalize' }, boardDuration: { color: '#A0AABB', fontSize: 8 }, boardConfirm: { alignSelf: 'flex-end', marginTop: 8, borderRadius: 5, backgroundColor: '#E7F7F0', paddingHorizontal: 8, paddingVertical: 5 }, boardConfirmText: { color: '#21845F', fontSize: 8, fontWeight: '800' }, boardEmpty: { color: '#97A2B3', textAlign: 'center', fontSize: 9, paddingTop: 25 },

  card: {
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
    gap: 12,
  },
  timeCol: {
    alignItems: 'center',
    minWidth: 44,
  },
  hora:     { fontSize: 15, fontWeight: '700', color: Colors.primary },
  duracion: { fontSize: 11, color: Colors.text.secondary, marginTop: 2 },

  infoCol:     { flex: 1, gap: 4 },
  patientName: { fontSize: 15, fontWeight: '600', color: Colors.text.primary },
  motivo:      { fontSize: 12, color: Colors.text.secondary },
  odontologo:  { fontSize: 12, color: Colors.text.secondary },

  actionsCol: { flexDirection: 'row', gap: 6 },
  actionBtn: {
    width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  confirmBtn: { backgroundColor: Colors.successLight },
  cancelBtn:  { backgroundColor: Colors.errorLight },
  editBtn: { backgroundColor: Colors.primaryLight },
  doneBtn:    { backgroundColor: Colors.primaryLight },
  actionBtnText: { fontSize: 14, fontWeight: '700', color: Colors.text.primary },

  empty: { alignItems: 'center', paddingTop: 60, gap: 10 },
  emptyIcon:  { fontSize: 48 },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: Colors.text.primary },
  emptyHint:  { fontSize: 13, color: Colors.text.secondary },

  fab: {
    position: 'absolute',
    bottom: 24, right: 24,
    width: 54, height: 54,
    borderRadius: 27,
    backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  fabIcon: { fontSize: 26, color: Colors.white, lineHeight: 30 },
  boardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 },
  boardEdit: { borderRadius: 5, backgroundColor: '#EDF3FE', paddingHorizontal: 8, paddingVertical: 5 },
  boardEditText: { color: '#3D6BCB', fontSize: 8, fontWeight: '800' },
  boardCancel: { borderRadius: 5, backgroundColor: '#FCEAEC', paddingHorizontal: 8, paddingVertical: 5 },
  boardCancelText: { color: '#B74655', fontSize: 8, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(8,15,28,0.56)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard: { width: '100%', maxWidth: 440, borderRadius: 18, borderWidth: 1, padding: 22 },
  modalTitle: { fontSize: 19, fontWeight: '800', marginBottom: 8 },
  modalMessage: { fontSize: 14, lineHeight: 21 },
  modalError: { color: '#C53E4B', fontSize: 13, marginTop: 12 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 20 },
  modalButton: { minWidth: 120 },
});
