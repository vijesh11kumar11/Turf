import React from 'react';
import { View } from 'react-native';
import WeekSlotsPanel from './WeekSlotsPanel';

type Props = {
  styles: any;
  parsedStart: Date | null;
  startDate: string;
  computedWeekEnd: string;
  startDayName: string;
  endDayName: string;
  setStartDate: (v: string) => void;
  showManage: boolean;
  setShowManage: (b: boolean) => void;
  weekRanges: any[];
  activeRangeId?: string;
  addWeekRange: () => void;
  removeWeekRange: (id: string) => void;
  setActiveRangeId: (id?: string) => void;
  updateWeekRange: (id: string, which: 'start' | 'end', value: string) => void;
  weekDates: Array<{ date: string; label: string; dow: number }>;
  selectDayChip: (id: string, which: 'start' | 'end', date: string) => void;
  theme?: 'stadium' | 'default';
};

const WeekRangesManager: React.FC<Props> = (props) => {
  const { styles, theme = 'stadium', ...rest } = props as any;
  return (
    <View style={{ marginTop: 8 }}>
      <WeekSlotsPanel styles={styles} theme={theme} {...(rest as any)} />
    </View>
  );
};

export default React.memo(WeekRangesManager);
