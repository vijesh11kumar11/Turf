import React from 'react';
import { View, Text } from 'react-native';
import TouchableOpacity from '../common/TouchableOpacity';

type Props = {
  mode: 'today' | 'week' | 'custom';
  setMode: (m: 'today' | 'week' | 'custom') => void;
  styles: any;
};

const ModeSelector: React.FC<Props> = ({ mode, setMode, styles }) => {
  return (
    <>
      <Text style={styles.label}>Mode</Text>
      <View style={styles.rowWrap}>
        {(['today', 'week', 'custom'] as const).map((m) => (
          <TouchableOpacity
            key={m}
            style={[styles.modeBtn, mode === m && styles.modeBtnActive]}
            onPress={() => setMode(m)}
          >
            <Text style={styles.modeText}>{m}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </>
  );
};

export default React.memo(ModeSelector);
