import React from 'react';
import { View, Text, Switch, TextInput } from 'react-native';
import TouchableOpacity from '../common/TouchableOpacity';

export interface StadiumTogglesProps {
  styles: any;
  mode: 'today'|'week'|'custom';
  showHeatmap: boolean;
  setShowHeatmap: (b: boolean)=> void;
  showMultiTimeline: boolean;
  setShowMultiTimeline: (b: boolean)=> void;
  startDate: string;
  endDate: string;
  showCalendar: boolean;
  setShowCalendar: (b: boolean)=> void;
  quickActionMode: 'CLOSE'|'PRICE';
  setQuickActionMode: (v: 'CLOSE'|'PRICE')=> void;
  quickPrice: string;
  setQuickPrice: (v: string)=> void;
}

const StadiumToggles: React.FC<StadiumTogglesProps> = ({ styles, mode, showHeatmap, setShowHeatmap, showMultiTimeline, setShowMultiTimeline, startDate, endDate, showCalendar, setShowCalendar, quickActionMode, setQuickActionMode, quickPrice, setQuickPrice }) => {
  // Hide all toggles for custom mode
  if (mode === 'custom') return null;
  
  return (
    <>
      <View style={{flexDirection:'row', flexWrap:'wrap', gap:12, marginTop:14}}>
        {mode==='custom' && (
          <View style={styles.toggleRow}><Text style={styles.toggleLabel}>Heatmap</Text><Switch value={showHeatmap} onValueChange={setShowHeatmap} /></View>
        )}
        {(mode==='custom' && startDate && endDate) && (
          <View style={styles.toggleRow}><Text style={styles.toggleLabel}>Multi-Day</Text><Switch value={showMultiTimeline} onValueChange={setShowMultiTimeline} /></View>
        )}
        {mode==='custom' && (
          <View style={styles.toggleRow}><Text style={styles.toggleLabel}>Calendar</Text><Switch value={showCalendar} onValueChange={setShowCalendar} /></View>
        )}
        {mode==='custom' && (
          <View style={styles.toggleRow}>
            <TouchableOpacity onPress={()=> setQuickActionMode(quickActionMode==='CLOSE'? 'PRICE':'CLOSE')}><Text style={[styles.toggleLabel,{textDecorationLine:'underline'}]}>{quickActionMode==='CLOSE'? 'Quick: Close':'Quick: Price'}</Text></TouchableOpacity>
          </View>
        )}
      </View>
      {mode==='custom' && quickActionMode==='PRICE' && (
        <View style={{marginTop:10, flexDirection:'row', alignItems:'center', gap:8}}>
          <Text style={{color:'#90caf9', fontSize:11, fontWeight:'600'}}>Quick Price</Text>
          <TextInput value={quickPrice} onChangeText={setQuickPrice} keyboardType='numeric' placeholder='₹' style={[styles.input,{flex:0,width:100, backgroundColor:'#17364d', color:'#fff', borderColor:'#275372', height:36, marginTop:0}]} />
          <Text style={{color:'#4fc3f7', fontSize:10}}>(Double-tap hour block)</Text>
        </View>
      )}
    </>
  );
};

export default React.memo(StadiumToggles);
