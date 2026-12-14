import React, { useState, useEffect } from 'react';
import { TrackedScrollView } from '../../components/TrackedScroll';
import {
  View, Text, StyleSheet, Alert,
  KeyboardAvoidingView, Platform, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import appointmentService from '../../services/appointmentService';
import patientService      from '../../services/patientService';
import userService         from '../../services/userService';
import Button    from '../../components/Button';
import Input     from '../../components/Input';
import Colors    from '../../constants/colors';
import { useAuth } from '../../context/AuthContext';
import { ROLES } from '../../constants/roles';
import { useAppUi } from '../../context/AppUiContext';
import { dateInputToIso, formatDate } from '../../utils/formatters';
import { useDataRefresh } from '../../services/dataRefresh';
import DateFieldWithCalendar from '../../components/DateFieldWithCalendar';

const ESTADOS = ['pendiente', 'confirmado', 'reprogramado', 'cancelado', 'realizado'];
const ESTADO_LABELS = {
  pendiente: 'Pendiente', confirmado: 'Confirmado',
  reprogramado: 'Reprogramado', cancelado: 'Cancelado', realizado: 'Realizado',
};
const DURACIONES = [15, 20, 30, 45, 60, 90];

const EMPTY = {
  pacienteId: '', odontologoId: '', fecha: '', hora: '',
  duracionMin: 30, motivo: '', notas: '', estado: 'pendiente',
};

function normalizeHoraInput(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 4);
}

function formatHoraForDisplay(value) {
  const digits = normalizeHoraInput(value);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

function formatHoraForApi(value) {
  const digits = normalizeHoraInput(value);
  return digits.length === 4 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

export default function AppointmentFormScreen({ route, navigation }) {
  const { user } = useAuth();
  const { colors } = useAppUi();
  const { mode = 'create', appointmentId, fecha: fechaDefault } = route?.params || {};
  const isEdit = mode === 'edit';
  const isDentist = user?.rol === ROLES.ODONTOLOGO;

  const [form, setForm]         = useState({ ...EMPTY, fecha: fechaDefault ? formatDate(fechaDefault) : '' });
  const [horaSelection, setHoraSelection] = useState({ start: 0, end: 0 });
  const [patients, setPatients] = useState([]);
  const [allPatients, setAllPatients] = useState([]);
  const [patientSearch, setPatientSearch] = useState('');
  const [patientResults, setPatientResults] = useState([]);
  const [patientSearchLoading, setPatientSearchLoading] = useState(false);
  const [patientSearchError, setPatientSearchError] = useState('');
  const [doctorSearch, setDoctorSearch] = useState('');
  const [odontologos, setOdontologos] = useState([]);
  const [loading, setLoading]   = useState(false);
  const [fetching, setFetching] = useState(true);
  const [initialEstado, setInitialEstado] = useState('pendiente');
  const normalizedDoctorQuery = doctorSearch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const filteredDentists = odontologos.filter((doctor) =>
    `${doctor.nombre} ${doctor.apellido}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(normalizedDoctorQuery)
  );
  const unavailableForDate = (doctor) => {
    const selectedDate = dateInputToIso(form.fecha);
    if (!selectedDate) return false;
    const until = doctor.disponibilidad_hasta?.slice(0, 10);
    return doctor.estado === 'inactivo' || (doctor.disponibilidad && doctor.disponibilidad !== 'disponible' && (!until || selectedDate <= until));
  };

  async function refreshReferenceLists() {
    try {
      const [pats, users] = await Promise.all([
        patientService.getAll(),
        isDentist ? Promise.resolve([user]) : userService.getDentists(),
      ]);
      setPatients(pats);
      setAllPatients(pats);
      setOdontologos(users);
    } catch {
      // Keep the form values already loaded if the network is temporarily unavailable.
    }
  }
  useDataRefresh(['patients', 'dentists'], refreshReferenceLists);

  // Cargar listas de pacientes y odontólogos
  useEffect(() => {
    async function loadData() {
      try {
        const [pats, users] = await Promise.all([
          patientService.getAll(),
          isDentist ? Promise.resolve([user]) : userService.getDentists(),
        ]);
        setPatients(pats);
        setAllPatients(pats);
        setOdontologos(users);
        if (isDentist && !isEdit) setForm((current) => ({ ...current, odontologoId: String(user.id) }));

        if (isEdit) {
          const appt = await appointmentService.getById(appointmentId);
          const appointmentDate = formatDate(appt.fecha);
          setForm({
            pacienteId:   String(appt.paciente_id),
            odontologoId: String(appt.odontologo_id),
            fecha:        appointmentDate,
            hora:         normalizeHoraInput(appt.hora),
            duracionMin:  appt.duracion_min || 30,
            motivo:       appt.motivo   || '',
            notas:        appt.notas    || '',
            estado:       appt.estado   || 'pendiente',
          });
          setInitialEstado(appt.estado || 'pendiente');
        }
      } catch {
        Alert.alert('Error', 'No se pudieron cargar los datos');
        navigation.goBack();
      } finally {
        setFetching(false);
      }
    }
    loadData();
  }, [isEdit, appointmentId, navigation, isDentist, user]);

  useEffect(() => {
    const query = patientSearch.trim();
    if (!query) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      setPatientSearchLoading(true);
      setPatientSearchError('');
      try {
        const matches = await patientService.getAll(query);
        if (active) setPatientResults(matches);
      } catch (err) {
        if (active) setPatientSearchError(err.response?.data?.message || 'No se pudo buscar pacientes.');
      } finally {
        if (active) setPatientSearchLoading(false);
      }
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [patientSearch]);

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function handlePatientSearch(value) {
    setPatientSearch(value);
    setPatientResults([]);
    if (!value.trim()) {
      setPatientSearchError('');
    }
  }

  function handleHoraChange(value) {
    const digits = normalizeHoraInput(value);
    set('hora', digits);
    const cursor = digits.length > 2 ? digits.length + 1 : digits.length;
    setHoraSelection({ start: cursor, end: cursor });
  }

  function validate() {
    if (!form.pacienteId)   { Alert.alert('Error', 'Seleccioná un paciente');     return false; }
    if (!form.odontologoId) { Alert.alert('Error', 'Seleccioná un odontólogo');   return false; }
    if (!form.fecha)        { Alert.alert('Error', 'Ingresá la fecha');            return false; }
    const selectedDentist = odontologos.find((doctor) => String(doctor.id) === form.odontologoId);
    if (selectedDentist && unavailableForDate(selectedDentist)) {
      Alert.alert('Odontólogo no disponible', `${selectedDentist.nombre} ${selectedDentist.apellido} no está disponible${selectedDentist.disponibilidad_hasta ? ` hasta el ${formatDate(selectedDentist.disponibilidad_hasta)}` : ''}.`);
      return false;
    }
    if (!form.hora)         { Alert.alert('Error', 'Ingresá la hora');             return false; }
    if (!dateInputToIso(form.fecha)) {
      Alert.alert('Error', 'La fecha debe tener formato DD/MM/AAAA');
      return false;
    }
    const timeDigits = normalizeHoraInput(form.hora);
    const hours = Number(timeDigits.slice(0, 2));
    const minutes = Number(timeDigits.slice(2, 4));
    if (timeDigits.length !== 4 || hours > 23 || minutes > 59) {
      Alert.alert('Error', 'La hora debe tener formato HH:MM');
      return false;
    }
    return true;
  }

  async function handleSubmit() {
    if (!validate()) return;
    setLoading(true);
    try {
      const payload: { pacienteId: number; odontologoId: number; fecha: string; hora: string; duracionMin: number; motivo: string | null; notas: string | null; estado?: string } = {
        pacienteId:   parseInt(form.pacienteId),
        odontologoId: parseInt(form.odontologoId),
        fecha:        dateInputToIso(form.fecha) || '',
        hora:         formatHoraForApi(form.hora),
        duracionMin:  form.duracionMin,
        motivo:       form.motivo || null,
        notas:        form.notas  || null,
      };

      if (isEdit) {
        if (isDentist && initialEstado === 'cancelado') payload.estado = 'pendiente';
        await appointmentService.update(appointmentId, payload);
        if (initialEstado !== form.estado) await appointmentService.changeEstado(appointmentId, form.estado);
        navigation.goBack();
      } else {
        await appointmentService.create({ ...payload, estado: isDentist ? 'pendiente' : form.estado });
        navigation.goBack();
      }
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'No se pudo guardar el turno');
    } finally {
      setLoading(false);
    }
  }

  if (fetching) {
    return <View style={styles.centered}><ActivityIndicator size="large" color={Colors.primary} /></View>;
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TrackedScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">

        <TouchableOpacity style={styles.backRow} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Volver atrás">
          <Text style={[styles.backText, { color: colors.primary }]}>‹  Volver</Text>
        </TouchableOpacity>

        {/* Paciente */}
        <Text style={styles.sectionLabel}>PACIENTE</Text>
        <View style={styles.section}>
          <Text style={styles.fieldLabel}>Buscá por nombre, apellido, teléfono, DNI, correo u otro dato *</Text>
          <Input value={patientSearch} onChangeText={handlePatientSearch} placeholder="Ej: Ana, 0981..., DNI, obra social..." leftIcon="🔎" autoCapitalize="none" showFocusStyle={false} removeAndroidUnderline />
          {patientSearchLoading && <ActivityIndicator color={colors.primary} style={styles.searchSpinner} />}
          {patientSearchError ? <Text style={styles.searchError}>{patientSearchError}</Text> : null}
          {!!patientSearch.trim() && !patientSearchLoading && !patientSearchError && patientResults.length === 0 && <Text style={styles.emptyMsg}>No se encontraron pacientes con esos datos.</Text>}
          {!!patientSearch.trim() && patientResults.slice(0, 8).map((p) => (
            <TouchableOpacity key={p.id} style={[styles.searchResult, { backgroundColor: colors.background, borderColor: String(p.id) === form.pacienteId ? colors.primary : colors.border }]} onPress={() => { set('pacienteId', String(p.id)); setPatientSearch(p.nombre + ' ' + p.apellido); }}>
              <View style={styles.resultCopy}>
                <Text style={[styles.resultName, { color: colors.text }]}>{p.apellido}, {p.nombre}</Text>
                <Text style={[styles.resultMeta, { color: colors.muted }]}>{[p.telefono, p.dni, p.correo, p.obra_social].filter(Boolean).join(' · ') || 'Sin datos de contacto adicionales'}</Text>
              </View>
              <Text style={[styles.resultCheck, { color: colors.primary }]}>{String(p.id) === form.pacienteId ? '✓' : '+'}</Text>
            </TouchableOpacity>
          ))}
          {!!form.pacienteId && <Text style={[styles.selectedSummary, { color: colors.primary }]}>{(() => { const selected = allPatients.find((p) => String(p.id) === form.pacienteId) || patientResults.find((p) => String(p.id) === form.pacienteId); return selected ? `Seleccionado: ${selected.apellido}, ${selected.nombre}` : 'Paciente seleccionado'; })()}</Text>}
          {patients.length === 0 && <Text style={styles.emptyMsg}>No hay pacientes activos. Creá el paciente antes de agendar.</Text>}
        </View>

        {/* Odontólogo */}
        {!isDentist && <Text style={styles.sectionLabel}>ODONTÓLOGO</Text>}
        {!isDentist &&
        <View style={styles.section}>
          <Text style={styles.fieldLabel}>Buscá y seleccioná el odontólogo *</Text>
          <Input value={doctorSearch} onChangeText={setDoctorSearch} placeholder="Nombre o apellido del odontólogo" leftIcon="🔎" autoCapitalize="none" showFocusStyle={false} removeAndroidUnderline />
          <View style={styles.chipRow}>
            {filteredDentists.map((o) => (
              <TouchableOpacity
                key={o.id}
                style={[styles.chip, String(o.id) === form.odontologoId && styles.chipActive, unavailableForDate(o) && styles.chipDisabled]}
                onPress={() => !unavailableForDate(o) && set('odontologoId', String(o.id))}
                disabled={unavailableForDate(o)}
              >
                <Text style={[styles.chipText, String(o.id) === form.odontologoId && styles.chipTextActive, unavailableForDate(o) && styles.chipTextDisabled]}>
                  Dr/a. {o.nombre} {o.apellido}{unavailableForDate(o) ? ` · ${o.disponibilidad === 'vacaciones' ? 'Vacaciones' : (o.disponibilidad_motivo || 'Ausente')}${o.disponibilidad_hasta ? ` hasta ${formatDate(o.disponibilidad_hasta)}` : ''}` : ''}
                </Text>
              </TouchableOpacity>
            ))}
            {Boolean(form.odontologoId && unavailableForDate(odontologos.find((doctor) => String(doctor.id) === form.odontologoId) || {})) && <Text style={styles.emptyMsg}>El profesional elegido no está disponible en esta fecha. Cambiá la fecha o seleccioná otro.</Text>}
            {odontologos.length === 0 && (
              <Text style={styles.emptyMsg}>No hay odontólogos activos</Text>
            )}
            {odontologos.length > 0 && filteredDentists.length === 0 && (
              <Text style={styles.emptyMsg}>No se encontraron odontólogos con ese nombre.</Text>
            )}
          </View>
        </View>}

        {/* Fecha y hora */}
        <Text style={styles.sectionLabel}>FECHA Y HORA</Text>
        <View style={styles.section}>
          <DateFieldWithCalendar label="Fecha *" value={form.fecha} onChange={(value) => set('fecha', value)} style={{ marginBottom: 12 }} />
          <Input
            label="Hora * (HH:MM)"
            value={formatHoraForDisplay(form.hora)}
            onChangeText={handleHoraChange}
            onFocus={() => {
              const cursor = formatHoraForDisplay(form.hora).length;
              setHoraSelection({ start: cursor, end: cursor });
            }}
            placeholder="10:00"
            keyboardType="numeric"
            selection={horaSelection}
            hint="Ingresá 4 números (por ejemplo 1000); se mostrará 10:00."
            showFocusStyle={false} removeAndroidUnderline
          />

          <Text style={styles.fieldLabel}>Duración</Text>
          <View style={styles.chipRow}>
            {DURACIONES.map((d) => (
              <TouchableOpacity
                key={d}
                style={[styles.chip, form.duracionMin === d && styles.chipActive]}
                onPress={() => set('duracionMin', d)}
              >
                <Text style={[styles.chipText, form.duracionMin === d && styles.chipTextActive]}>
                  {d}m
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Motivo y notas */}
        <Text style={styles.sectionLabel}>DETALLES</Text>
        <View style={styles.section}>
          <Input
            label="Motivo de la consulta"
            value={form.motivo}
            onChangeText={(v) => set('motivo', v)}
            placeholder="Ej: Control, limpieza, dolor..."
            showFocusStyle={false} removeAndroidUnderline
          />
          <Input
            label="Notas internas"
            value={form.notas}
            onChangeText={(v) => set('notas', v)}
            multiline
            numberOfLines={3}
            style={{ minHeight: 70, textAlignVertical: 'top' }}
            showFocusStyle={false} removeAndroidUnderline
          />
        </View>

        {/* Estado (solo edición) */}
        {isEdit && user?.rol === ROLES.ADMINISTRADOR && (
          <>
            <Text style={styles.sectionLabel}>ESTADO</Text>
            <View style={styles.section}>
              <View style={styles.chipRow}>
                {ESTADOS.filter((e) => user?.rol !== ROLES.RECEPCION || e !== 'realizado').map((e) => (
                  <TouchableOpacity
                    key={e}
                    style={[styles.chip, form.estado === e && styles.chipActive]}
                    onPress={() => set('estado', e)}
                  >
                    <Text style={[styles.chipText, form.estado === e && styles.chipTextActive]}>
                      {ESTADO_LABELS[e]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </>
        )}

        <Button
          title={isEdit ? 'Guardar cambios' : 'Crear turno'}
          onPress={handleSubmit}
          loading={loading}
          size="lg"
          style={styles.submitBtn}
        />
      </TrackedScrollView>

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex:    { flex: 1, backgroundColor: Colors.background },
  centered:{ flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 16, paddingBottom: 40 },
  backRow: { alignSelf: 'flex-start', paddingVertical: 8, paddingRight: 14 },
  backText: { fontSize: 16, fontWeight: '700' },

  sectionLabel: {
    fontSize: 11, fontWeight: '700', color: Colors.text.label,
    letterSpacing: 1, marginBottom: 8, marginTop: 16, marginLeft: 2,
  },
  section: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },

  fieldLabel: {
    fontSize: 13, fontWeight: '600', color: Colors.text.secondary,
    marginBottom: 8, letterSpacing: 0.3,
  },
  dateFieldRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  dateInputContainer: { flex: 1, marginBottom: 0 },
  calendarButton: {
    width: 48, height: 48, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderRadius: 10,
  },
  calendarButtonIcon: { fontSize: 19 },
  calendarBackdrop: {
    flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  calendarModal: {
    width: '100%', maxWidth: 370, borderRadius: 18, padding: 18,
    borderWidth: 1, borderColor: Colors.cardBorder,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 8,
  },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  calendarHeading: { fontSize: 18, fontWeight: '700' },
  calendarClose: { fontSize: 30, lineHeight: 32, paddingHorizontal: 4 },
  calendarMonthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  calendarMonthButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  calendarMonthArrow: { fontSize: 30, lineHeight: 34 },
  calendarMonthTitle: { fontSize: 16, fontWeight: '700', textTransform: 'capitalize' },
  calendarWeekdayRow: { flexDirection: 'row', marginBottom: 4 },
  calendarWeekday: { width: '14.2857%', textAlign: 'center', fontSize: 12, fontWeight: '600', paddingVertical: 8 },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarDayCell: { width: '14.2857%', height: 42, alignItems: 'center', justifyContent: 'center' },
  calendarDayButton: {
    width: 36, height: 36, alignItems: 'center', justifyContent: 'center',
    borderRadius: 18, borderWidth: 1, borderColor: 'transparent',
  },
  calendarDayText: { fontSize: 14 },
  calendarDayTextSelected: { color: Colors.white, fontWeight: '700' },
  calendarFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border },
  calendarFooterText: { fontSize: 14, fontWeight: '700', paddingVertical: 8, paddingHorizontal: 4 },
  selectorScroll: { marginBottom: 4 },
  selectorChip: {
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 8, borderWidth: 1.5,
    borderColor: Colors.border, backgroundColor: Colors.white,
    marginRight: 8,
  },
  selectorChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  selectorText:       { fontSize: 13, color: Colors.text.secondary },
  selectorTextActive: { fontSize: 13, color: Colors.primary, fontWeight: '600' },
  searchResult: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderRadius: 10, marginBottom: 7 },
  resultCopy: { flex: 1, paddingRight: 8 },
  resultName: { fontSize: 14, fontWeight: '700' },
  resultMeta: { fontSize: 11, marginTop: 3 },
  resultCheck: { fontSize: 18, fontWeight: '800', paddingHorizontal: 5 },
  selectedSummary: { fontSize: 12, fontWeight: '700', marginTop: 6 },
  searchSpinner: { marginVertical: 10 },
  searchError: { color: Colors.error, fontSize: 12, marginBottom: 8 },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 20, borderWidth: 1.5,
    borderColor: Colors.border, backgroundColor: Colors.white,
  },
  chipActive:     { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  chipDisabled: { opacity: 0.5, backgroundColor: '#ECEFF3', borderColor: '#C8CED8' },
  chipTextDisabled: { color: '#667085' },
  chipText:       { fontSize: 13, color: Colors.text.secondary },
  chipTextActive: { fontSize: 13, color: Colors.primary, fontWeight: '600' },

  emptyMsg:   { fontSize: 13, color: Colors.text.secondary },
  submitBtn:  { marginTop: 24 },
});
