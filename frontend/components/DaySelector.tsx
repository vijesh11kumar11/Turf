import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

interface DaySelectorProps {
  selectedDays: number[];
  onToggleDay: (day: number) => void;
}

const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const DaySelector: React.FC<DaySelectorProps> = ({ selectedDays, onToggleDay }) => {
  return (
    <View style={styles.rowWrap}>
      {dayNames.map((day, index) => (
        <TouchableOpacity
          key={day}
          style={[styles.chip, selectedDays.includes(index + 1) && styles.chipActive]}
          onPress={() => onToggleDay(index + 1)}
        >
          <Text style={styles.chipText}>{day}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: {
    backgroundColor: '#f2f2f2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#d0d0d0',
  },
  chipActive: { backgroundColor: '#1976d2', borderColor: '#1976d2' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#000' },
});

export default DaySelector;
