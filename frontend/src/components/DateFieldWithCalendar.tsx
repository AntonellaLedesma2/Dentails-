import React, { useState } from 'react';
import { Modal, StyleProp, StyleSheet, Text, TextInput, TouchableOpacity, View, ViewStyle } from 'react-native';
import { useAppUi } from '../context/AppUiContext';
import { dateInputToIso, formatDate, maskDateInput } from '../utils/formatters';
import CalendarDatePicker from './CalendarDatePicker';
import { TrackedScrollView } from './TrackedScroll';

type Props = {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  minDate?: string;
  style?: StyleProp<ViewStyle>;
};

export default function DateFieldWithCalendar({ label, value, onChange, minDate, style }: Props) {
  const { colors } = useAppUi();
  const [calendarVisible, setCalendarVisible] = useState(false);
  const selectedDate = dateInputToIso(value) || undefined;

  return (
    <View style={style}>
      {label ? <Text style={[styles.label, { color: colors.muted }]}>{label}</Text> : null}
      <View style={styles.row}>
        <TextInput
          value={value}
          onChangeText={(text) => onChange(maskDateInput(text))}
          placeholder="DD/MM/AAAA"
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          accessibilityLabel={label || 'Fecha'}
        />
        <TouchableOpacity
          style={[styles.calendarButton, { borderColor: colors.border, backgroundColor: colors.surface }]}
          onPress={() => setCalendarVisible(true)}
          accessibilityRole="button"
          accessibilityLabel={`Elegir fecha${label ? `: ${label}` : ''}`}
        >
          <Text style={[styles.calendarIcon, { color: colors.primary }]}>▦</Text>
        </TouchableOpacity>
      </View>
      <Modal visible={calendarVisible} transparent animationType="fade" onRequestClose={() => setCalendarVisible(false)}>
        <View style={styles.overlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setCalendarVisible(false)} accessibilityLabel="Cerrar calendario" />
          <View style={[styles.modal, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{label || 'Elegí una fecha'}</Text>
              <TouchableOpacity onPress={() => setCalendarVisible(false)} accessibilityRole="button" accessibilityLabel="Cerrar calendario">
                <Text style={[styles.close, { color: colors.muted }]}>×</Text>
              </TouchableOpacity>
            </View>
            <TrackedScrollView contentContainerStyle={styles.calendarContent}>
              <CalendarDatePicker
                key={selectedDate || 'empty-date'}
                value={selectedDate}
                minDate={minDate}
                onChange={(date) => { onChange(formatDate(date)); setCalendarVisible(false); }}
              />
            </TrackedScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minWidth: 0, height: 44, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, fontSize: 15 },
  calendarButton: { width: 44, height: 44, borderWidth: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  calendarIcon: { fontSize: 19, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 18 },
  modal: { width: '100%', maxWidth: 520, maxHeight: '90%', alignSelf: 'center', borderWidth: 1, borderRadius: 16, padding: 14 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  close: { fontSize: 28, lineHeight: 30, paddingHorizontal: 6 },
  calendarContent: { paddingBottom: 8 },
});
