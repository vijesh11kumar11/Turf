import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface UnitCardProps {
  name: string;
  kind: 'UNIT' | 'BUNDLE';
  slotCount?: number;
  childUnits?: string[];
  propagateDown?: boolean;
}

const UnitCard: React.FC<UnitCardProps> = ({ name, kind, slotCount, childUnits, propagateDown }) => {
  return (
    <View style={[styles.unitCard, kind === 'BUNDLE' && styles.bundleCard]}>
      <Text style={styles.unitTitle}>
        {name} <Text style={styles.badge}>{kind}</Text>
      </Text>
      {kind === 'BUNDLE' && childUnits?.length ? (
        <Text style={styles.childText}>Children: {childUnits.length}</Text>
      ) : null}
      {kind === 'BUNDLE' && (
        <Text style={styles.childText}>Cascade Close: {propagateDown ? 'ON' : 'OFF'}</Text>
      )}
      <Text style={styles.count}>Slots: {slotCount ?? 0}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  unitCard: { backgroundColor: '#1c2537', padding: 12, borderRadius: 8, marginBottom: 10 },
  bundleCard: { borderWidth: 1, borderColor: '#ffbf47' },
  unitTitle: { color: '#fff', fontSize: 16, fontWeight: '600' },
  badge: { fontSize: 12, color: '#ffbf47' },
  childText: { color: '#cad3e5', marginTop: 4, fontSize: 12 },
  count: { color: '#9fb3d9', marginTop: 4, fontSize: 12 },
});

export default UnitCard;
