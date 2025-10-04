import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

interface PresetSelectorProps {
  onSelectPreset: (hours: number[]) => void;
}

const presets = [
  { label: 'Morning (6-10)', ranges: [{ start: '06:00', end: '10:00' }] },
  { label: 'Peak Eve (18-22)', ranges: [{ start: '18:00', end: '22:00' }] },
  { label: 'All Day', ranges: [{ start: '00:00', end: '24:00' }] },
];

const PresetSelector: React.FC<PresetSelectorProps> = ({ onSelectPreset }) => {
  return (
    <View style={styles.rowWrap}>
      {presets.map((preset) => (
        <TouchableOpacity
          key={preset.label}
          style={styles.presetBtn}
          onPress={() => {
            const hours: number[] = [];
            preset.ranges.forEach((range) => {
              const startHour = parseInt(range.start.split(':')[0], 10);
              const endHour = parseInt(range.end.split(':')[0], 10);
              for (let hour = startHour; hour < endHour; hour++) {
                hours.push(hour);
              }
            });
            onSelectPreset(hours);
          }}
        >
          <Text style={styles.presetText}>{preset.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  presetBtn: {
    backgroundColor: '#37474f',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  presetText: { color: '#fff', fontSize: 11, fontWeight: '600' },
});

export default PresetSelector;
