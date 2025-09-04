import React, { useEffect, useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../../config/env';

interface Props {
  visible: boolean;
  onClose: () => void;
  unitName?: string;
  unitId?: string;
  date: string; // YYYY-MM-DD
  hour: number; // 0..23
  slots: any[]; // slots for that hour (already filtered)
}

const DURATIONS_PREVIEW = [30,60,120];

const SlotDetailModal: React.FC<Props> = ({ visible, onClose, unitName, unitId, date, hour, slots }) => {
  const [evaluating,setEvaluating] = useState(false);
  const [evalResults,setEvalResults] = useState<any[]>([]);
  const [error,setError] = useState<string|undefined>();

  const hh = String(hour).padStart(2,'0');
  const dateStr = date;

  const runEvaluate = async () => {
    if(!unitId) return;
    setEvaluating(true); setEvalResults([]); setError(undefined);
    try {
      const results:any[] = [];
      for(const dur of DURATIONS_PREVIEW){
        const time = hh+':00'; // hour start
        try {
          const res = await axios.get(`${API_BASE_URL}/owner/slot-rules/evaluate`, { params:{ date: dateStr, time, unitId } });
          results.push({ duration: dur, action: res.data?.action, price: res.data?.price });
        } catch(e:any){ results.push({ duration: dur, error: e.response?.data?.error || e.message }); }
      }
      setEvalResults(results);
    } catch(e:any){ setError(e.message); } finally { setEvaluating(false); }
  };

  useEffect(()=> { if(visible) runEvaluate(); },[visible, unitId, dateStr, hour]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>{unitName||'Unit'} • {dateStr} {hh}:00</Text>
            <TouchableOpacity onPress={onClose}><Text style={styles.close}>✕</Text></TouchableOpacity>
          </View>
          <ScrollView style={{maxHeight:280}}>
            <Text style={styles.sectionLabel}>Slots ({slots.length})</Text>
            {slots.length===0 && <Text style={styles.empty}>No generated slots for this hour.</Text>}
            {slots.map(s=> {
              const startLabel = new Date(s.startTime).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
              const discount = s.baseComparisonPrice && s.price && s.baseComparisonPrice > s.price ? Math.round(((s.baseComparisonPrice - s.price)/s.baseComparisonPrice)*100) : null;
              const special = s.isSpecialPrice;
              const blockedReasons:string[]=[];
              if(s.blockedByBundle) blockedReasons.push('Blocked by bundle');
              if(s.blockedByUnits?.length) blockedReasons.push('Bundle blocked by booked unit(s)');
              return (
                <View key={s._id} style={[styles.slotRow, s.status==='booked' && styles.booked, s.status==='closed' && styles.closed, s.status==='reserved' && styles.reserved]}>
                  <Text style={styles.slotRowText}>
                    {startLabel} • {s.durationMinutes}m • {s.status}{s.price? ' ₹'+s.price:''}
                    {special && ' (Special)'}
                    {discount? ` (-${discount}%)`:''}
                  </Text>
                  {blockedReasons.length>0 && (
                    <Text style={styles.blockedLine}>↳ {blockedReasons.join(', ')}</Text>
                  )}
                </View>
              );
            })}
            <Text style={[styles.sectionLabel,{marginTop:12}]}>Pricing Preview</Text>
            {evaluating && <ActivityIndicator size="small" color="#1976d2" style={{marginTop:6}} />}
            {!evaluating && (
              <View style={{marginTop:4}}>
                {evalResults.map(r=> (
                  <Text key={r.duration} style={styles.evalLine}>{r.duration}m: {r.error? 'Error '+r.error : (r.action==='CLOSE'? 'Closed' : (r.price!=null? '₹'+r.price : '—'))}</Text>
                ))}
              </View>
            )}
            {error && <Text style={styles.error}>{error}</Text>}
          </ScrollView>
          <TouchableOpacity onPress={runEvaluate} style={styles.refreshBtn} disabled={evaluating}>
            <Text style={styles.refreshText}>{evaluating? 'Updating...' : 'Re-Evaluate'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop:{ flex:1, backgroundColor:'rgba(0,0,0,0.55)', justifyContent:'flex-end' },
  card:{ backgroundColor:'#fff', padding:16, borderTopLeftRadius:20, borderTopRightRadius:20, maxHeight:'80%' },
  headerRow:{ flexDirection:'row', justifyContent:'space-between', alignItems:'center' },
  title:{ fontSize:14, fontWeight:'700' },
  close:{ fontSize:18, fontWeight:'700', color:'#d32f2f' },
  sectionLabel:{ marginTop:6, fontSize:12, fontWeight:'700', color:'#37474f' },
  empty:{ fontSize:11, color:'#555', marginTop:4 },
  slotRow:{ paddingVertical:4 },
  slotRowText:{ fontSize:11, fontWeight:'600', color:'#102033' },
  booked:{}, closed:{}, reserved:{},
  evalLine:{ fontSize:11, marginTop:2, color:'#102033' },
  error:{ marginTop:8, fontSize:11, color:'#d32f2f' },
  refreshBtn:{ marginTop:12, backgroundColor:'#1976d2', paddingVertical:10, borderRadius:10, alignItems:'center' },
  refreshText:{ color:'#fff', fontWeight:'700', fontSize:13 }
  ,blockedLine:{ fontSize:10, color:'#546e7a', marginTop:2, marginLeft:4 }
});

export default SlotDetailModal;
