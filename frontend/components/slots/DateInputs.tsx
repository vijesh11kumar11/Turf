import React from 'react';
import { View, TextInput, Platform } from 'react-native';

type Props = {
  styles: any;
  startDate: string;
  endDate: string;
  setStartDate: (v: string) => void;
  setEndDate: (v: string) => void;
  customExclusions?: string;
  setCustomExclusions?: (v: string) => void;
  children?: React.ReactNode;
};

const DateInputs: React.FC<Props> = ({ styles, startDate, endDate, setStartDate, setEndDate, customExclusions, setCustomExclusions, children }) => {
  const [exStart, setExStart] = React.useState<string>('');
  const [exEnd, setExEnd] = React.useState<string>('');

  React.useEffect(()=>{
    if(customExclusions){
      const parts = customExclusions.split(',').map(s=> s.trim()).filter(Boolean);
      setExStart(parts[0]||''); setExEnd(parts[1]||'');
    }
  },[customExclusions]);

  React.useEffect(()=>{
    if(setCustomExclusions) setCustomExclusions([exStart, exEnd].filter(Boolean).join(','));
  },[exStart, exEnd, setCustomExclusions]);

  // Web: render native date inputs for easy calendar selection.
  if(Platform.OS === 'web'){
    return (
      <div style={{display:'flex', gap:8, alignItems:'center'}}>
        <div style={{display:'flex', gap:8, alignItems:'center'}}>
          <input type="date" value={startDate || ''} onChange={(e:any)=> setStartDate(e.target.value)} style={{padding:10, borderRadius:6, border:'1px solid #275372', background:'#0d2233', color:'#e1f5fe'}} />
          <input type="date" value={endDate || ''} onChange={(e:any)=> setEndDate(e.target.value)} style={{padding:10, borderRadius:6, border:'1px solid #275372', background:'#0d2233', color:'#e1f5fe'}} />
        </div>
        <div style={{display:'flex', gap:6, alignItems:'center'}}>
          <label style={{color:'#90a4ae', fontSize:12}}>Exception</label>
          <input type="date" value={exStart || ''} onChange={(e:any)=> setExStart(e.target.value)} style={{padding:8, borderRadius:6, border:'1px solid #275372', background:'#10293d', color:'#e1f5fe'}} />
          <span style={{color:'#90a4ae'}}>—</span>
          <input type="date" value={exEnd || ''} onChange={(e:any)=> setExEnd(e.target.value)} style={{padding:8, borderRadius:6, border:'1px solid #275372', background:'#10293d', color:'#e1f5fe'}} />
        </div>
        {children}
      </div>
    );
  }

  // Native fallback: keep simple text inputs (existing behavior)
  return (
    <View style={styles.row}>
      <TextInput style={styles.input} placeholder="Start YYYY-MM-DD" value={startDate} onChangeText={setStartDate} />
      <TextInput style={styles.input} placeholder="End YYYY-MM-DD" value={endDate} onChangeText={setEndDate} />
      <TextInput style={styles.input} placeholder="Exception Start" value={exStart} onChangeText={setExStart} />
      <TextInput style={styles.input} placeholder="Exception End" value={exEnd} onChangeText={setExEnd} />
      {children}
    </View>
  );
};

export default React.memo(DateInputs);
