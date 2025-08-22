import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, RefreshControl, ScrollView, TextInput, Alert, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE_URL } from '../config/env';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

interface SlotItem {
  _id: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  price: number;
  baseComparisonPrice?: number;
  discountPercent?: number | null;
  status: 'available' | 'reserved' | 'booked' | 'closed';
  bookedByUser?: { userId: string; username?: string };
}

const statusColors: Record<string,string> = {
  available: '#2e7d32',
  reserved: '#f9a825',
  booked: '#c62828',
  closed: '#6c757d'
};

const OwnerSlotsScreen: React.FC = () => {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [slots,setSlots] = useState<SlotItem[]>([]);
  const [loading,setLoading] = useState(true);
  const [refreshing,setRefreshing] = useState(false);
  const [filter,setFilter] = useState<'all'|'today'|'week'>('today');
  const [statusFilter,setStatusFilter] = useState<{[k:string]:boolean}>({ available:true, reserved:true, booked:true, closed:true });
  const [searchDate,setSearchDate] = useState('');
  const [deleting,setDeleting] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const token = await AsyncStorage.getItem('authToken');
      if(!token) return;
      const params: any = {};
      const now = new Date();
      const fmtLocal = (d:Date) => d.toLocaleDateString('en-CA');
      if(searchDate){
        params.date = searchDate;
      } else if(filter==='today'){
        params.date = fmtLocal(now);
      } else if(filter==='week'){
        params.from = fmtLocal(now);
        const to = new Date(now); to.setDate(to.getDate()+6);
        params.to = fmtLocal(to);
      } else if(filter==='all') {
        params.from = fmtLocal(now);
        const to = new Date(now); to.setDate(to.getDate()+30);
        params.to = fmtLocal(to);
      }
      const statuses = Object.keys(statusFilter).filter(k=> statusFilter[k]);
      if(statuses.length && statuses.length<4) params.status = statuses.join(',');
      const res = await axios.get(`${API_BASE_URL}/owner/slots`, { params, headers:{ Authorization:`Bearer ${token}` }});
      if(res.data.success){ setSlots(res.data.slots); }
    } catch(e){ console.error('load slots', e); } finally { setLoading(false); }
  };

  useFocusEffect(useCallback(()=> { load(); }, [filter, statusFilter, searchDate]));

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const toggleStatus = (s:string) => setStatusFilter(p=> ({...p, [s]: !p[s]}));

  const setSlotAction = async (id:string, action:'open'|'close') => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      if(!token) return;
      await axios.patch(`${API_BASE_URL}/owner/slots/${id}/status`, { action }, { headers:{ Authorization:`Bearer ${token}` }});
      await load();
    } catch(e){ console.error('set status', e); }
  };

  const deleteAll = async (force=false) => {
    try {
      setDeleting(true);
      const token = await AsyncStorage.getItem('authToken');
      if(!token) return;
      const url = `${API_BASE_URL}/owner/slots${force? '?force=1':''}`;
      const res = await axios.delete(url, { headers:{ Authorization:`Bearer ${token}` }});
      await load();
      Alert.alert('Delete Slots', `Deleted ${res.data.deleted} of ${res.data.preCount || '?'} slots${res.data.force? ' (forced)':''}.`);
    } catch(e){ console.error('delete slots', e); Alert.alert('Error','Delete failed'); } finally { setDeleting(false); }
  };

  const confirmDelete = () => {
    // Native platforms: use Alert with buttons
    if(Platform.OS !== 'web'){
      Alert.alert('Delete Slots','Delete all AVAILABLE & CLOSED slots? (Booked/Reserved kept)',[
        { text:'Cancel', style:'cancel' },
        { text:'Delete', style:'destructive', onPress: ()=> { console.log('Deleting non-force'); deleteAll(false); } },
        { text:'Force All', onPress: ()=> Alert.alert('Force Delete','This removes every slot including reserved/booked. Continue?',[
          { text:'Cancel', style:'cancel' },
          { text:'Delete All', style:'destructive', onPress: ()=> { console.log('Deleting FORCE'); deleteAll(true); } }
        ]) }
      ]);
      return;
    }
    // Web fallback: window.confirm style (Alert with multiple buttons not supported identically)
    try {
      // @ts-ignore
      const basic = window.confirm('Delete all AVAILABLE & CLOSED slots? (Booked/Reserved kept)');
      if(!basic) return;
      // @ts-ignore
      const force = window.confirm('Force delete INCLUDING reserved/booked? Press OK to FORCE, Cancel for normal delete');
      console.log('Web delete confirmed', { force });
      deleteAll(!!force);
    } catch(e){
      // Fallback single path
      deleteAll(false);
    }
  };

  // Grouping
  const groups = useMemo(()=>{
    const by: Record<string, SlotItem[]> = {};
    slots.forEach(s=> {
      const k = new Date(s.startTime).toLocaleDateString('en-CA');
      (by[k] ||= []).push(s);
    });
    return Object.entries(by).map(([key, list])=> ({
      key,
      label: new Date(list[0].startTime).toLocaleDateString(undefined,{ weekday:'short', month:'short', day:'numeric'}),
      slots: list.sort((a,b)=> new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
    })).sort((a,b)=> a.key.localeCompare(b.key));
  }, [slots]);

  const fmtTime = (d:Date) => {
    let h = d.getHours();
    const m = d.getMinutes();
    const period = h < 12 ? 'AM':'PM';
    h = h % 12; if(h===0) h=12; return `${h}:${m.toString().padStart(2,'0')} ${period}`;
  };
  const filteredGroups = groups.map(g=> ({...g, slots: g.slots.filter(s=> statusFilter[s.status])})).filter(g=> g.slots.length);

  return (
    <View style={styles.container}>
      <View style={styles.header}> 
        <TouchableOpacity onPress={()=> nav.goBack()}><Text style={styles.back}>←</Text></TouchableOpacity>
        <Text style={styles.title}>My Slots</Text>
        <View style={{flexDirection:'row', alignItems:'center', gap:10}}>
          <TouchableOpacity onPress={confirmDelete} disabled={deleting}>
            <Text style={[styles.deleteAll, deleting && {opacity:0.4}]}>🗑️</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={()=> nav.navigate('CreateSlots')}><Text style={styles.add}>＋</Text></TouchableOpacity>
        </View>
      </View>
      <View style={styles.filters}>
        {(['today','week','all'] as const).map(f=> (
          <TouchableOpacity key={f} style={[styles.filterBtn, filter===f && styles.filterActive]} onPress={()=> setFilter(f)}>
            <Text style={[styles.filterText, filter===f && styles.filterTextActive]}>{f}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.searchRow}>
        <TextInput placeholder="YYYY-MM-DD" value={searchDate} onChangeText={setSearchDate} style={styles.searchInput}/>
        <TouchableOpacity style={styles.searchBtn} onPress={load}><Text style={styles.searchBtnText}>Go</Text></TouchableOpacity>
        {searchDate ? <TouchableOpacity style={styles.clearBtn} onPress={()=> { setSearchDate(''); }}><Text style={styles.clearBtnText}>✕</Text></TouchableOpacity> : null}
      </View>
      <View style={styles.statusFilters}>
  {(['available','reserved','booked','closed'] as const).map(s=> (
          <TouchableOpacity key={s} style={[styles.statusChip, statusFilter[s] && styles.statusChipActive]} onPress={()=> toggleStatus(s)}>
            <Text style={styles.statusChipText}>{s}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}><View style={[styles.legendDot,{backgroundColor:'#fff', borderColor:'#2e7d32', borderWidth:2}]}/><Text style={styles.legendText}>Available</Text></View>
        <View style={styles.legendItem}><View style={[styles.legendDot,{backgroundColor:'#fff8c2', borderColor:'#f9a825'}]}/><Text style={styles.legendText}>Reserved</Text></View>
        <View style={styles.legendItem}><View style={[styles.legendDot,{backgroundColor:'#2e7d32'}]}/><Text style={styles.legendText}>Booked</Text></View>
        <View style={styles.legendItem}><View style={[styles.legendDot,{backgroundColor:'#b0bec5'}]}/><Text style={styles.legendText}>Closed</Text></View>
      </View>
      {loading ? <View style={styles.loader}><ActivityIndicator/></View> : filteredGroups.length===0 ? <View style={styles.loader}><Text style={styles.empty}>No slots</Text></View> : (
        <ScrollView contentContainerStyle={{ padding:16 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}> 
          {filteredGroups.map(g=> (
            <View key={g.key} style={styles.groupBlock}>
              <Text style={styles.groupHeader}>{g.label}</Text>
              <View style={styles.slotWrap}>
                {g.slots.map(s=> {
                  const start = new Date(s.startTime);
                  const label = `${fmtTime(start)}\n(${s.durationMinutes}m)`;
                  const chipStyles = [styles.slotChip];
                  if(s.status==='available') chipStyles.push(styles.slotAvailable);
                  if(s.status==='reserved') chipStyles.push(styles.slotReserved);
                  if(s.status==='booked') chipStyles.push(styles.slotBooked);
                  if(s.status==='closed') chipStyles.push(styles.slotClosed);
                  return (
                    <TouchableOpacity key={s._id} style={chipStyles} onLongPress={()=>{
                      if(s.status==='available') setSlotAction(s._id,'close');
                      else if(s.status==='closed') setSlotAction(s._id,'open');
                    }}>
                      <Text style={[styles.slotText, s.status==='booked' && {color:'#fff'}]}>{label}</Text>
                      {s.status==='booked' && s.bookedByUser && <Text style={styles.userTag}>{s.bookedByUser.username || s.bookedByUser.userId}</Text>}
                      {s.status==='reserved' && <Text style={styles.userTag}>Hold</Text>}
                      {s.baseComparisonPrice && s.baseComparisonPrice> s.price && <Text style={styles.discountTag}>-{s.discountPercent}%</Text>}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container:{ flex:1, backgroundColor:'#f5f6f8' },
  header:{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', paddingHorizontal:16, paddingTop:50, paddingBottom:12, backgroundColor:'#fff', borderBottomWidth:1, borderBottomColor:'#e0e0e0' },
  back:{ fontSize:22 },
  title:{ fontSize:18, fontWeight:'700' },
  add:{ fontSize:24 },
  deleteAll:{ fontSize:22 },
  filters:{ flexDirection:'row', paddingHorizontal:16, paddingTop:10, gap:8 },
  filterBtn:{ backgroundColor:'#e0e0e0', paddingHorizontal:12, paddingVertical:6, borderRadius:20 },
  filterActive:{ backgroundColor:'#1976d2' },
  filterText:{ color:'#333', fontWeight:'600', textTransform:'capitalize' },
  filterTextActive:{ color:'#fff' },
  statusFilters:{ flexDirection:'row', paddingHorizontal:16, marginTop:10, gap:8 },
  statusChip:{ backgroundColor:'#ddd', paddingHorizontal:10, paddingVertical:4, borderRadius:16 },
  statusChipActive:{ backgroundColor:'#455a64' },
  statusChipText:{ color:'#fff', fontSize:12, fontWeight:'600', textTransform:'uppercase' },
  loader:{ flex:1, alignItems:'center', justifyContent:'center', padding:32 },
  empty:{ textAlign:'center', marginTop:8, color:'#555' },
  groupBlock:{ marginBottom:28 },
  groupHeader:{ fontSize:15, fontWeight:'700', marginBottom:10, color:'#263238' },
  slotWrap:{ flexDirection:'row', flexWrap:'wrap', gap:10 },
  slotChip:{ width:90, minHeight:70, borderRadius:12, padding:6, alignItems:'center', justifyContent:'center', borderWidth:2, position:'relative', backgroundColor:'#fff', borderColor:'#ccc' },
  slotAvailable:{ width:90, minHeight:70, borderRadius:12, padding:6, alignItems:'center', justifyContent:'center', borderWidth:2, position:'relative', backgroundColor:'#fff', borderColor:'#2e7d32' },
  slotReserved:{ width:90, minHeight:70, borderRadius:12, padding:6, alignItems:'center', justifyContent:'center', borderWidth:2, position:'relative', backgroundColor:'#fff8c2', borderColor:'#f9a825' },
  slotBooked:{ width:90, minHeight:70, borderRadius:12, padding:6, alignItems:'center', justifyContent:'center', borderWidth:2, position:'relative', backgroundColor:'#2e7d32', borderColor:'#1b5e20' },
  slotClosed:{ width:90, minHeight:70, borderRadius:12, padding:6, alignItems:'center', justifyContent:'center', borderWidth:2, position:'relative', backgroundColor:'#b0bec5', borderColor:'#90a4ae' },
  slotText:{ fontSize:12, fontWeight:'700', textAlign:'center', color:'#1b2830', lineHeight:16 },
  userTag:{ marginTop:4, fontSize:10, fontWeight:'600', color:'#0d47a1' },
  discountTag:{ position:'absolute', top:4, right:4, backgroundColor:'#d32f2f', color:'#fff', fontSize:10, paddingHorizontal:4, borderRadius:6 },
  legendRow:{ flexDirection:'row', flexWrap:'wrap', gap:14, paddingHorizontal:16, marginTop:14, marginBottom:4 },
  legendItem:{ flexDirection:'row', alignItems:'center', gap:6 },
  legendDot:{ width:16, height:16, borderRadius:8, backgroundColor:'#ccc' },
  legendText:{ fontSize:12, color:'#37474f', fontWeight:'600' },
  searchRow:{ flexDirection:'row', alignItems:'center', gap:8, paddingHorizontal:16, marginTop:12 },
  searchInput:{ flex:1, backgroundColor:'#fff', borderRadius:8, borderWidth:1, borderColor:'#cfd8dc', height:40, paddingHorizontal:10 },
  searchBtn:{ backgroundColor:'#1976d2', paddingHorizontal:14, paddingVertical:10, borderRadius:8 },
  searchBtnText:{ color:'#fff', fontWeight:'700' },
  clearBtn:{ backgroundColor:'#eceff1', paddingHorizontal:10, paddingVertical:10, borderRadius:8 },
  clearBtnText:{ color:'#37474f', fontWeight:'700' }
});

export default OwnerSlotsScreen;
