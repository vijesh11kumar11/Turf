import React from 'react';
import { View, TextInput } from 'react-native';

type Props = {
  styles: any;
  startDate: string;
  endDate: string;
  setStartDate: (v: string) => void;
  setEndDate: (v: string) => void;
  children?: React.ReactNode;
};

const DateInputs: React.FC<Props> = ({ styles, startDate, endDate, setStartDate, setEndDate, children }) => {
  return (
    <View style={styles.row}>
      <TextInput style={styles.input} placeholder="Start YYYY-MM-DD" value={startDate} onChangeText={setStartDate} />
      <TextInput style={styles.input} placeholder="End YYYY-MM-DD" value={endDate} onChangeText={setEndDate} />
      {children}
    </View>
  );
};

export default React.memo(DateInputs);
