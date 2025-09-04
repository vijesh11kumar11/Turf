import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import axios from 'axios';

interface Props {
  visible: boolean;
  onClose: () => void;
  unitId?: string | null;
  turfId?: string | null;
}

const API_BASE = process.env.EXPO_PUBLIC_API_BASE || 'http://localhost:5000';

const PricingPreviewModal: React.FC<Props> = ({ visible, onClose, unitId, turfId }) => {
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0,10));
  const [time, setTime] = useState<string>('18:00');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setLoading(true); setError(null); setResult(null);
    try {
      const params: any = { date, time };
      if(turfId) params.turfId = turfId;
      if(unitId) params.unitId = unitId;
      const r = await axios.get(`${API_BASE}/owner/slot-rules/evaluate`, { params });
      setResult(r.data);
    } catch(e:any){ setError(e?.response?.data?.error?.message || e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Pricing Preview</Text>
          <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
          <TextInput value={date} onChangeText={setDate} style={styles.input} placeholder="2025-08-26" placeholderTextColor="#5f7189" />
          <Text style={styles.label}>Time (HH:MM)</Text>
          <TextInput value={time} onChangeText={setTime} style={styles.input} placeholder="18:00" placeholderTextColor="#5f7189" />
          <View style={styles.row}>
            <TouchableOpacity style={[styles.btn,{ backgroundColor:'#2d8bff'}]} onPress={run} disabled={loading}>
              <Text style={styles.btnTxt}>{loading? '...' : 'Evaluate'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn,{ backgroundColor:'#555'}]} onPress={onClose}>
              <Text style={styles.btnTxt}>Close</Text>
            </TouchableOpacity>
          </View>
          {loading && <ActivityIndicator style={{ marginTop:10 }} />}
          {error && <Text style={styles.error}>{error}</Text>}
          {result && !error && (
            <View style={{ marginTop:10 }}>
              <Text style={styles.result}>Action: {result.action}</Text>
              {result.price!=null && <Text style={styles.result}>Price: {result.price}</Text>}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop:{ flex:1, backgroundColor:'rgba(0,0,0,0.6)', justifyContent:'center', padding:20 },
  card:{ backgroundColor:'#142033', borderRadius:12, padding:16 },
  title:{ color:'#fff', fontSize:18, fontWeight:'700', marginBottom:12 },
  label:{ color:'#9fb3d9', fontSize:12, marginTop:6 },
  input:{ backgroundColor:'#1c2b41', color:'#fff', padding:8, marginTop:4, borderRadius:6 },
  row:{ flexDirection:'row', justifyContent:'space-between', marginTop:12 },
  btn:{ paddingVertical:10, paddingHorizontal:16, borderRadius:8 },
  btnTxt:{ color:'#fff', fontWeight:'600' },
  error:{ color:'#ff5d5d', marginTop:10 },
  result:{ color:'#fff', fontSize:14 }
});

export default PricingPreviewModal;
