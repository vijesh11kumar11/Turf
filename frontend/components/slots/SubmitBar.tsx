import React from 'react';
import { Text } from 'react-native';
import TouchableOpacity from '../common/TouchableOpacity';

type Props = {
  styles: any;
  mode: 'today' | 'week' | 'custom';
  submitting: boolean;
  weekRanges: Array<{ locked?: boolean }>;
  customStagedLen: number;
  onPress: () => void;
};

const SubmitBar: React.FC<Props> = ({ styles, mode, submitting, weekRanges, customStagedLen, onPress }) => {
  const disabled = submitting || (mode === 'week' && weekRanges.length > 0 && weekRanges.every((r) => r.locked)) || (mode === 'custom' && customStagedLen === 0);
  const label = submitting
    ? 'Submitting...'
    : mode === 'week'
    ? weekRanges.length > 0 && weekRanges.every((r) => r.locked)
      ? 'Saved'
      : 'Save'
    : mode === 'custom'
    ? customStagedLen ? 'Save Rules & Generate Slots' : 'Set Base Price First'
    : 'Generate Slots';

  return (
    <TouchableOpacity disabled={disabled} style={[styles.submitBtn, disabled && { opacity: 0.5 }]} onPress={onPress}>
      <Text style={styles.submitText}>{label}</Text>
    </TouchableOpacity>
  );
};

export default React.memo(SubmitBar);
