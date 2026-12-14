import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppUi } from '../context/AppUiContext';
import { formatDate } from '../utils/formatters';

const WEEKDAYS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export default function CalendarDatePicker({ value, onChange, minDate }: { value?: string; onChange: (value: string) => void; minDate?: string }) {
  const { colors } = useAppUi();
  const [base, setBase] = useState(() => {
    const selected = value ? new Date(`${value}T12:00:00`) : new Date();
    return new Date(selected.getFullYear(), selected.getMonth(), 1, 12);
  });
  const moveMonth = (amount: number) => setBase((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1, 12));
  const months = [0, 1].map((offset) => new Date(base.getFullYear(), base.getMonth() + offset, 1, 12));
  return <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <View style={styles.header}>
      <TouchableOpacity onPress={() => moveMonth(-1)} style={[styles.nav, { borderColor: colors.border }]} accessibilityRole="button" accessibilityLabel="Meses anteriores"><Text style={[styles.navText, { color: colors.text }]}>‹</Text></TouchableOpacity>
      <Text style={[styles.heading, { color: colors.text }]}>Elegí una fecha · 2 meses</Text>
      <TouchableOpacity onPress={() => moveMonth(2)} style={[styles.nav, { borderColor: colors.border }]} accessibilityRole="button" accessibilityLabel="Meses siguientes"><Text style={[styles.navText, { color: colors.text }]}>›</Text></TouchableOpacity>
    </View>
    <Text style={[styles.selected, { color: colors.primary }]}>{value ? `Fecha seleccionada: ${formatDate(value)}` : 'Seleccioná un día'}</Text>
    {months.map((month) => {
      const title = month.toLocaleDateString('es', { month: 'long', year: 'numeric' });
      const first = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
      const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
      return <View key={`${month.getFullYear()}-${month.getMonth()}`} style={styles.month}>
        <Text style={[styles.monthTitle, { color: colors.text }]}>{title}</Text>
        <View style={styles.grid}>{WEEKDAYS.map((day) => <Text key={day} style={[styles.weekday, { color: colors.muted }]}>{day}</Text>)}
          {Array.from({ length: first }, (_, i) => <View key={`blank-${i}`} style={styles.day} />)}
          {Array.from({ length: count }, (_, i) => {
            const date = new Date(month.getFullYear(), month.getMonth(), i + 1, 12);
            const dateIso = iso(date); const selected = value === dateIso; const disabled = Boolean(minDate && dateIso < minDate);
            return <TouchableOpacity key={dateIso} disabled={disabled} onPress={() => onChange(dateIso)} accessibilityRole="button" accessibilityState={{ selected, disabled }} style={[styles.day, styles.dayButton, selected && { backgroundColor: colors.primary }, disabled && styles.disabled]}><Text style={{ color: selected ? '#fff' : colors.text, fontWeight: selected ? '800' : '500' }}>{i + 1}</Text></TouchableOpacity>;
          })}
        </View>
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({ card: { borderWidth: 1, borderRadius: 13, padding: 12, marginBottom: 14 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, heading: { fontSize: 14, fontWeight: '800' }, nav: { width: 34, height: 34, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, navText: { fontSize: 25, lineHeight: 28 }, selected: { fontSize: 12, fontWeight: '700', marginTop: 5, marginBottom: 5 }, month: { marginTop: 7 }, monthTitle: { textTransform: 'capitalize', fontSize: 13, fontWeight: '700', marginBottom: 5 }, grid: { flexDirection: 'row', flexWrap: 'wrap' }, weekday: { width: '14.2857%', textAlign: 'center', fontSize: 10, fontWeight: '700', paddingVertical: 4 }, day: { width: '14.2857%', height: 32, alignItems: 'center', justifyContent: 'center' }, dayButton: { borderRadius: 8 }, disabled: { opacity: 0.3 } });
