import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, Text, View } from 'react-native';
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
          <Input label="Desde (DD/MM/AAAA) *" value={fechaInicio} onChangeText={(value) => setFechaInicio(maskDateInput(value))} placeholder="DD/MM/AAAA" keyboardType="numeric" showFocusStyle={false} removeAndroidUnderline />
          <Input label="Hasta (opcional)" value={fechaFin} onChangeText={(value) => setFechaFin(maskDateInput(value))} placeholder="DD/MM/AAAA" keyboardType="numeric" showFocusStyle={false} removeAndroidUnderline />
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
          <Button title="Editar aviso" onPress={() => startEdit(item)} disabled={saving} variant="outline" size="sm" style={styles.editButton} />
        </Card>
      ))}
      {!loading && items.length === 0 && (
        <Card style={styles.card}>
          <Text style={[styles.empty, { color: colors.muted }]}>{isDentist ? 'Todavía no enviaste avisos.' : 'No hay ausencias notificadas.'}</Text>
        </Card>
      )}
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
  empty: { fontSize: 14, textAlign: 'center', paddingVertical: 10 },
});
