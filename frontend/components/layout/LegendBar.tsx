import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import WhistleIcon from '../icons/WhistleIcon';
import ScoreboardIcon from '../icons/ScoreboardIcon';
import FloodlightIcon from '../icons/FloodlightIcon';
import TrophyIcon from '../icons/TrophyIcon';
import { useToast } from '../common/ToastProvider';

interface LegendBarProps { compact?: boolean }

// Central legend used across owner stadium / layout screens
// Colors must stay in sync with FieldCanvas + slot status mapping
const LEGEND_ITEMS: Array<{ key:string; label:string; style:any; note?:string; icon?: React.ReactNode }> = [
  { key:'booked', label:'Booked', style:{ backgroundColor:'#d32f2f' }, icon:<FloodlightIcon size={16} color="#d32f2f" /> },
  { key:'reserved', label:'Reserved', style:{ backgroundColor:'#ff9800' }, icon:<FloodlightIcon size={16} color="#ff9800" /> },
  { key:'closed', label:'Closed', style:{ backgroundColor:'#607d8b' }, note:'Closed by rule', icon:<WhistleIcon size={16} color="#607d8b" /> },
  { key:'blocked', label:'Blocked', style:{ backgroundColor:'#8d6e63' }, note:'Bundle ↔ child exclusivity', icon:<WhistleIcon size={16} color="#8d6e63" /> },
  { key:'special', label:'Special', style:{ backgroundColor:'rgba(52,152,219,0.55)', borderWidth:1, borderColor:'#0d47a1' }, note:'Explicit price', icon:<ScoreboardIcon size={16} color="#0d47a1" /> },
  { key:'bundle', label:'Bundle', style:{ backgroundColor:'rgba(255,191,71,0.25)', borderWidth:1, borderColor:'#ffbf47', borderStyle:'dashed' }, note:'Composite field', icon:<TrophyIcon size={16} color="#ffbf47" /> },
  { key:'conflict', label:'Conflict', style:{ backgroundColor:'#ff5252', opacity:0.4 }, note:'Mismatch states', icon:<TrophyIcon size={16} color="#ff5252" /> }
];

const LegendBar: React.FC<LegendBarProps> = ({ compact }) => {
  const toast = useToast();
  return (
    <View style={[styles.row, compact && { marginTop:6 }]}> 
      {LEGEND_ITEMS.map(item => (
        <TouchableOpacity
          key={item.key}
          style={styles.item}
          onPress={()=> item.note && toast.show(`${item.label}: ${item.note}`, { kind:'info', duration:2600 })}
        >
          <View style={[styles.swatch, item.style]} />
          {item.icon}
          <Text style={styles.label}>{item.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row:{ flexDirection:'row', flexWrap:'wrap', gap:14, marginTop:10 },
  item:{ flexDirection:'row', alignItems:'center', gap:6, paddingRight:4 },
  swatch:{ width:16, height:16, borderRadius:5, backgroundColor:'#ccc' },
  label:{ fontSize:11, fontWeight:'600', color:'#17364d' }
});

export default LegendBar;
