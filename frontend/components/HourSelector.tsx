import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

interface HourSelectorProps {
  selectedHours: number[];
  onToggleHour: (hour: number) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const hourLabel = (hour: number) => {
  const period = hour < 12 ? 'AM' : 'PM';
  const hr12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hr12} ${period}`;
};

const HourSelector: React.FC<HourSelectorProps> = ({ selectedHours, onToggleHour }) => {
  return (
    <View style={styles.rowWrap}>
      {HOURS.map((hour) => (
        <TouchableOpacity
          key={hour}
          style={[styles.hourBox, selectedHours.includes(hour) && styles.hourSelected]}
          onPress={() => onToggleHour(hour)}
        >
          <Text style={styles.hourText}>{hourLabel(hour)}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  hourBox: {
    width: 60,
    height: 36,
    borderRadius: 6,
    backgroundColor: '#eee',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hourSelected: { backgroundColor: '#1976d2' },
  hourText: { fontSize: 11, color: '#000' },
});

export default HourSelector;
