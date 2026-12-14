import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { TrackedScrollView } from '../../components/TrackedScroll';
import Button from '../../components/Button';
import Card from '../../components/Card';
import Input from '../../components/Input';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../constants/roles';
import { useAppUi } from '../../context/AppUiContext';
import absenceService from '../../services/absenceService';
import { useDataRefresh } from '../../services/dataRefresh';
import { dateInputToIso, formatDate, maskDateInput } from '../../utils/formatters';
import CalendarDatePicker from '../../components/CalendarDatePicker';

function todayDisplay() {
  return formatDate(new Date());
}

export default function AbsenceRequestsScreen() {
  const { user } = useAuth();
  const { colors } = useAppUi();
  const isDentist = user?.rol === ROLES.ODONTOLOGO;
  const [items, setItems] = useState([]);
  const [fechaInicio, setFechaInicio] = useState(todayDisplay());
  const [fechaFin, setFechaFin] = useState('');
  const [motivo, setMotivo] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [calendarTarget, setCalendarTarget] = useState(null);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewMessage, setReviewMessage] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);
  const canReview = user?.rol === ROLES.ADMINISTRADOR || user?.rol === ROLES.RECEPCION;

  async function review(estado) {
    if (!reviewTarget) return;
    setReviewSaving(true);
    try { await absenceService.review(reviewTarget.id, { estado, respuesta: reviewMessage }); setReviewTarget(null); setReviewMessage(''); await load(); }
    catch (err) { setError(err.response?.data?.message || 'No se pudo guardar la revisión.'); }
    finally { setReviewSaving(false); }
  }

  const load = useCallback(async () => {
    try {
      setItems(await absenceService.getAll());
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudieron cargar los avisos de ausencia.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useDataRefresh('absences', load);
  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function submit() {
    setError('');
    setSuccess('');
    const startIso = dateInputToIso(fechaInicio);
    const endIso = fechaFin.trim() ? dateInputToIso(fechaFin) : null;
    if (!startIso) { setError('Ingresá la fecha inicial como DD/MM/AAAA.'); return; }
    if (fechaFin.trim() && !endIso) { setError('Ingresá la fecha final como DD/MM/AAAA.'); return; }
    if (endIso && endIso < startIso) { setError('La fecha final no puede ser anterior a la inicial.'); return; }
    if (motivo.trim().length < 3) { setError('Contanos brevemente el motivo de la ausencia.'); return; }

    setSaving(true);
    try {
      const data = { fechaInicio: startIso, fechaFin: endIso, motivo: motivo.trim() };
      if (editingId !== null) {
        await absenceService.update(editingId, data);
        setSuccess('Aviso de ausencia actualizado.');
        setEditingId(null);
      } else {
        await absenceService.create(data);
        setSuccess('Aviso enviado. Recepción y administración ya pueden verlo.');
      }
      setMotivo('');
      setFechaInicio(todayDisplay());
      setFechaFin('');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo enviar el aviso. Intentá nuevamente.');
    } finally { setSaving(false); }
  }

  function startEdit(item) {
    setEditingId(Number(item.id));
    setFechaInicio(formatDate(item.fecha_inicio));
    setFechaFin(item.fecha_fin ? formatDate(item.fecha_fin) : '');
    setMotivo(item.motivo || '');
    setError('');
    setSuccess('');
  }

  function cancelEdit() {
    setEditingId(null);
    setFechaInicio(todayDisplay());
    setFechaFin('');
    setMotivo('');
    setError('');
  }

  function renderDateField(label, value, onChangeText, field) {
    return <View style={styles.dateFieldGroup}>
      <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600', marginBottom: 6 }}>{label}</Text>
      <View style={styles.dateFieldRow}>
        <TextInput value={value} onChangeText={(text) => onChangeText(maskDateInput(text))} placeholder="DD/MM/AAAA" keyboardType="numbers-and-punctuation" maxLength={10} style={[styles.dateInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]} accessibilityLabel={label} />
        <TouchableOpacity style={[styles.dateCalendarButton, { borderColor: colors.border, backgroundColor: colors.surface }]} onPress={() => setCalendarTarget(field)} accessibilityRole="button" accessibilityLabel={`Elegir fecha ${field === 'inicio' ? 'inicial' : 'final'}`}><Text style={{ color: colors.primary, fontSize: 18 }}>▦</Text></TouchableOpacity>
      </View>
    </View>;
  }

  return (
    <TrackedScrollView
      style={[styles.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} />}
    >
      <View style={styles.heading}>
        <Text style={[styles.eyebrow, { color: colors.primary }]}>{isDentist ? 'ORGANIZACIÓN DE AGENDA' : 'PERSONAL CLÍNICO'}</Text>
        <Text style={[styles.title, { color: colors.text }]}>{isDentist ? 'Avisar una ausencia' : 'Ausencias informadas'}</Text>
        <Text style={[styles.subtitle, { color: colors.muted }]}>
          {isDentist ? 'El aviso queda disponible para recepción y administración.' : 'Avisos enviados por odontología a recepción y administración.'}
        </Text>
      </View>

      {(isDentist || editingId !== null) && (
        <Card title={editingId !== null ? 'Editar aviso de ausencia' : 'Nuevo aviso'} style={styles.card}>
          {renderDateField('Desde *', fechaInicio, setFechaInicio, 'inicio')}
          {renderDateField('Hasta (opcional)', fechaFin, setFechaFin, 'fin')}
          <Input label="Motivo *" value={motivo} onChangeText={setMotivo} placeholder="Ej. enfermedad, licencia…" maxLength={160} multiline showFocusStyle={false} removeAndroidUnderline />
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {success ? <Text accessibilityRole="status" style={styles.success}>{success}</Text> : null}
          <View style={styles.formActions}>
            <Button title={editingId !== null ? 'Guardar cambios' : 'Enviar aviso'} onPress={submit} loading={saving} size="md" style={styles.submit} />
            {editingId !== null && <Button title="Cancelar" onPress={cancelEdit} disabled={saving} variant="outline" size="md" />}
          </View>
        </Card>
      )}

      {!isDentist && editingId === null && error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {loading ? <ActivityIndicator color={colors.primary} size="large" style={styles.loader} /> : items.map((item) => (
        <Card key={item.id} style={styles.card}>
          <Text style={[styles.person, { color: colors.text }]}>{item.odontologo_nombre} {item.odontologo_apellido}</Text>
          <Text style={[styles.date, { color: colors.primary }]}>
            {formatDate(item.fecha_inicio)}{item.fecha_fin ? ` al ${formatDate(item.fecha_fin)}` : ''}
          </Text>
          <Text style={[styles.reason, { color: colors.muted }]}>{item.motivo}</Text>
          <Text style={[styles.sent, { color: colors.muted }]}>Notificado · {formatDate(item.creado_en)}</Text>
          <Text style={[styles.status, { color: item.estado === 'aprobada' ? '#16845D' : item.estado === 'rechazada' ? '#C42D38' : colors.primary }]}>{item.estado === 'aprobada' ? 'Aprobada' : item.estado === 'rechazada' ? 'Rechazada' : 'En revisión'}</Text>
          {item.respuesta ? <Text style={[styles.reason, { color: colors.muted }]}>Mensaje: {item.respuesta}</Text> : null}
          {isDentist && <Button title="Editar aviso" onPress={() => startEdit(item)} disabled={saving} variant="outline" size="sm" style={styles.editButton} />}
          {canReview && <Button title="Revisar aviso" onPress={() => { setReviewTarget(item); setReviewMessage(item.respuesta || ''); }} variant="outline" size="sm" style={styles.editButton} />}
        </Card>
      ))}
      {!loading && items.length === 0 && (
        <Card style={styles.card}>
          <Text style={[styles.empty, { color: colors.muted }]}>{isDentist ? 'Todavía no enviaste avisos.' : 'No hay ausencias notificadas.'}</Text>
        </Card>
      )}
      <Modal visible={calendarTarget !== null} transparent animationType="fade" onRequestClose={() => setCalendarTarget(null)}>
        <View style={styles.modalBackdrop}><TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setCalendarTarget(null)} accessibilityLabel="Cerrar calendario" />
          <View style={[styles.calendarModal, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.calendarModalHeader}><Text style={[styles.reviewTitle, { color: colors.text }]}>{calendarTarget === 'inicio' ? 'Elegí la fecha inicial' : 'Elegí la fecha final'}</Text><TouchableOpacity onPress={() => setCalendarTarget(null)} accessibilityLabel="Cerrar"><Text style={[styles.calendarClose, { color: colors.muted }]}>×</Text></TouchableOpacity></View>
            <TrackedScrollView contentContainerStyle={styles.calendarScroll}>
              {calendarTarget !== null && <CalendarDatePicker value={dateInputToIso(calendarTarget === 'inicio' ? fechaInicio : fechaFin) || undefined} minDate={calendarTarget === 'fin' ? dateInputToIso(fechaInicio) || undefined : undefined} onChange={(value) => { if (calendarTarget === 'inicio') setFechaInicio(formatDate(value)); else setFechaFin(formatDate(value)); setCalendarTarget(null); }} />}
            </TrackedScrollView>
          </View>
        </View>
      </Modal>
      <Modal visible={Boolean(reviewTarget)} transparent animationType="fade" onRequestClose={() => !reviewSaving && setReviewTarget(null)}>
        <View style={styles.modalBackdrop}><TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => !reviewSaving && setReviewTarget(null)} /><View style={[styles.reviewModal, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.reviewTitle, { color: colors.text }]}>Revisar ausencia</Text><Text style={{ color: colors.muted }}>{reviewTarget?.odontologo_nombre} {reviewTarget?.odontologo_apellido}</Text>
          <TextInput value={reviewMessage} onChangeText={setReviewMessage} placeholder="Mensaje opcional para el odontólogo" multiline maxLength={500} style={[styles.messageInput, { color: colors.text, borderColor: colors.border }]} />
          <View style={styles.reviewActions}><TouchableOpacity disabled={reviewSaving} style={styles.reviewButton} onPress={() => review('revision')}><Text style={{ color: colors.primary, fontWeight: '700' }}>En revisión</Text></TouchableOpacity><TouchableOpacity disabled={reviewSaving} style={styles.reviewButton} onPress={() => review('rechazada')}><Text style={{ color: '#C42D38', fontWeight: '700' }}>Rechazar</Text></TouchableOpacity><TouchableOpacity disabled={reviewSaving} style={[styles.reviewButton, styles.approveButton]} onPress={() => review('aprobada')}><Text style={{ color: '#fff', fontWeight: '700' }}>Aprobar</Text></TouchableOpacity></View>
          {reviewSaving ? <ActivityIndicator color={colors.primary} /> : null}
        </View></View>
      </Modal>
    </TrackedScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 1000, alignSelf: 'center', padding: 20, paddingBottom: 40 },
  heading: { marginBottom: 16 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { fontSize: 25, fontWeight: '800', marginTop: 5 },
  subtitle: { fontSize: 14, lineHeight: 20, marginTop: 6 },
  card: { marginBottom: 12 },
  submit: { alignSelf: 'flex-start', minWidth: 155 },
  formActions: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  editButton: { alignSelf: 'flex-start', marginTop: 8 },
  error: { color: '#C53E4B', fontSize: 13, lineHeight: 18, marginBottom: 10 },
  success: { color: '#14805E', fontSize: 13, lineHeight: 18, marginBottom: 10 },
  loader: { marginVertical: 24 },
  person: { fontSize: 16, fontWeight: '800' },
  date: { fontSize: 14, fontWeight: '700', marginTop: 8 },
  reason: { fontSize: 14, lineHeight: 20, marginTop: 6 },
  sent: { fontSize: 11, marginTop: 12 },
  status: { fontSize: 13, fontWeight: '800', marginTop: 8 }, modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 20 }, reviewModal: { width: '100%', maxWidth: 500, alignSelf: 'center', borderWidth: 1, borderRadius: 16, padding: 20, gap: 12 }, reviewTitle: { fontSize: 19, fontWeight: '800' }, messageInput: { minHeight: 80, borderWidth: 1, borderRadius: 9, padding: 10, textAlignVertical: 'top' }, reviewActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }, reviewButton: { paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: '#D7DEE8', borderRadius: 8 }, approveButton: { backgroundColor: '#16845D', borderColor: '#16845D' },
  dateFieldGroup: { marginBottom: 12 }, dateFieldRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, dateInput: { flex: 1, minWidth: 0, height: 44, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 15 }, dateCalendarButton: { width: 44, height: 44, borderWidth: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, calendarModal: { width: '100%', maxWidth: 520, maxHeight: '90%', alignSelf: 'center', borderWidth: 1, borderRadius: 16, padding: 14 }, calendarModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }, calendarClose: { fontSize: 28, paddingHorizontal: 6 }, calendarScroll: { paddingBottom: 8 },
  empty: { fontSize: 14, textAlign: 'center', paddingVertical: 10 },
});
