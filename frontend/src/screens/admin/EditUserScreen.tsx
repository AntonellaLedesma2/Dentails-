import React, { useEffect, useState } from 'react';
import { TrackedScrollView } from '../../components/TrackedScroll';
import {
  View, Text, StyleSheet, Alert,
  KeyboardAvoidingView, Platform, ActivityIndicator, TouchableOpacity,
} from 'react-native';
import userService from '../../services/userService';
import Button from '../../components/Button';
import Input from '../../components/Input';
import RoleBadge from '../../components/RoleBadge';
import Colors from '../../constants/colors';
import { ROLES, ROLE_LABELS } from '../../constants/roles';
import { dateInputToIso, formatDate, maskDateInput } from '../../utils/formatters';

const rolesOptions = Object.values(ROLES);

export default function EditUserScreen({ route, navigation }) {
  const { userId } = route.params;

  const [user, setUser]     = useState(null);
  const [rol, setRol]       = useState('');
  const [disponibilidad, setDisponibilidad] = useState('disponible');
  const [disponibilidadHasta, setDisponibilidadHasta] = useState('');
  const [disponibilidadMotivo, setDisponibilidadMotivo] = useState('');
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const data = await userService.getById(userId);
        setUser(data);
        setRol(data.rol);
        setDisponibilidad(data.disponibilidad || 'disponible');
        setDisponibilidadHasta(formatDate(data.disponibilidad_hasta));
        setDisponibilidadMotivo(data.disponibilidad_motivo || '');
} catch {
        Alert.alert('Error', 'No se pudo cargar el usuario');
        navigation.goBack();
      } finally {
        setLoading(false);
      }
    }
    load();
}, [userId, navigation]);

  async function handleSave() {
    if (disponibilidadHasta && !dateInputToIso(disponibilidadHasta)) {
      Alert.alert('Fecha inválida', 'Ingresá la fecha como DD/MM/AAAA.');
      return;
    }
    if (rol === user.rol && (user.rol !== ROLES.ODONTOLOGO || (disponibilidad === user.disponibilidad && disponibilidadHasta === formatDate(user.disponibilidad_hasta) && disponibilidadMotivo === (user.disponibilidad_motivo || '')))) {
      navigation.goBack();
      return;
    }
    setSaving(true);
    try {
      await userService.update(userId, {
        rol,
        ...(user.rol === ROLES.ODONTOLOGO ? { disponibilidad, disponibilidadHasta: dateInputToIso(disponibilidadHasta) || null, disponibilidadMotivo: disponibilidadMotivo || null } : {}),
      });
      Alert.alert('Éxito', 'Usuario actualizado correctamente', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'No se pudo actualizar');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <TrackedScrollView contentContainerStyle={styles.container}>
        {/* Info del usuario */}
        <View style={styles.userCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user.nombre[0]}{user.apellido[0]}</Text>
          </View>
          <View>
            <Text style={styles.userName}>{user.nombre} {user.apellido}</Text>
            <Text style={styles.userEmail}>{user.correo}</Text>
            <RoleBadge rol={user.rol} />
          </View>
        </View>

        {user.rol === ROLES.ODONTOLOGO && <>
          <Text style={styles.label}>Disponibilidad en agenda</Text>
          <Text style={styles.availabilityHint}>Los turnos nuevos se bloquearán durante el período indicado.</Text>
          <View style={styles.availabilityOptions}>
            {[['disponible', 'Disponible'], ['ausente', 'Ausente / no vino'], ['vacaciones', 'De vacaciones']].map(([value, label]) => (
              <TouchableOpacity key={value} style={[styles.availabilityOption, disponibilidad === value && styles.roleRowActive]} onPress={() => setDisponibilidad(value)} accessibilityRole="radio" accessibilityState={{ checked: disponibilidad === value }}>
                <Text style={[styles.roleText, disponibilidad === value && styles.roleTextActive]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {disponibilidad !== 'disponible' && <>
            <Input label="No disponible hasta (inclusive) (DD/MM/AAAA)" value={disponibilidadHasta} onChangeText={(value) => setDisponibilidadHasta(maskDateInput(value))} placeholder="15/12/2026" />
            <Input label="Motivo (opcional)" value={disponibilidadMotivo} onChangeText={setDisponibilidadMotivo} placeholder="Ausencia, licencia..." />
          </>}
        </>}

        {/* Selector de rol */}
        <Text style={styles.label}>Cambiar rol</Text>
        <View style={styles.rolesCol}>
          {rolesOptions.map((r) => (
            <TouchableOpacity
              key={r}
              style={[styles.roleRow, rol === r && styles.roleRowActive]}
              onPress={() => setRol(r)}
              accessibilityRole="radio"
              accessibilityState={{ checked: rol === r }}
            >
              <View style={[styles.radio, rol === r && styles.radioActive]}>
                {rol === r && <View style={styles.radioDot} />}
              </View>
              <Text style={[styles.roleText, rol === r && styles.roleTextActive]}>
                {ROLE_LABELS[r]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Button
          title="Guardar cambios"
          onPress={handleSave}
          loading={saving}
          disabled={rol === user.rol && (user.rol !== ROLES.ODONTOLOGO || (disponibilidad === user.disponibilidad && disponibilidadHasta === formatDate(user.disponibilidad_hasta) && disponibilidadMotivo === (user.disponibilidad_motivo || '')))}
          style={styles.btn}
        />
      </TrackedScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex:    { flex: 1, backgroundColor: Colors.background },
  centered:{ flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { padding: 20, paddingBottom: 40 },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 28,
    elevation: 2,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '700', color: Colors.primaryDark },
  userName:   { fontSize: 16, fontWeight: '600', color: Colors.text.primary, marginBottom: 2 },
  userEmail:  { fontSize: 13, color: Colors.text.secondary, marginBottom: 6 },
  label: { fontSize: 14, fontWeight: '500', color: Colors.text.primary, marginBottom: 12 },
  rolesCol: { gap: 10, marginBottom: 24 },
  availabilityHint: { fontSize: 12, color: Colors.text.secondary, marginBottom: 10 },
  availabilityOptions: { gap: 8, marginBottom: 14 },
  availabilityOption: { padding: 13, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, backgroundColor: Colors.card },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
  },
  roleRowActive:  { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.gray[300],
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive:  { borderColor: Colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  roleText:       { fontSize: 15, color: Colors.text.secondary },
  roleTextActive: { fontSize: 15, color: Colors.primaryDark, fontWeight: '600' },
  btn: { marginTop: 4 },
});
