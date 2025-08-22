import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet, ScrollView, Alert } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';

const HOURS = Array.from({length:24},(_,i)=> i);
const hourLabel = (h:number)=> {
  const period = h < 12 ? 'AM':'PM';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12} ${period}`;
};

// map Mon..Sun checkboxes to bitmask
function daysToMask(days:number[]){ return days.reduce((m,d)=> m | (1 << (d-1)), 0); }

const dayNames = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

const presets = [
  { label:'Morning (6-10)', ranges:[{start:'06:00',end:'10:00'}] },
  { label:'Peak Eve (18-22)', ranges:[{start:'18:00',end:'22:00'}] },
  { label:'All Day', ranges:[{start:'00:00',end:'24:00'}] }
];

const CustomRulesBuilder: React.FC = () => {
  const [startDate,setStartDate] = useState('');
  const [endDate,setEndDate] = useState('');
  const [selectedDays,setSelectedDays] = useState<number[]>([1,2,3,4,5]); // default weekdays
  const [excluded,setExcluded] = useState<string[]>([]);
  const [hourStage,setHourStage] = useState<number[]>([]);
  const [action,setAction] = useState<'CLOSE'|'PRICE'|undefined>();
  const [price,setPrice] = useState('');
  const [timeRanges,setTimeRanges] = useState<{start:string; end:string;}[]>([]);
  const [pendingRules,setPendingRules] = useState<any[]>([]);
  const [submitting,setSubmitting] = useState(false);

  const toggleDay=(d:number)=> setSelectedDays(prev=> prev.includes(d)? prev.filter(x=>x!==d): [...prev,d].sort((a,b)=>a-b));
  const toggleHour=(h:number)=> setHourStage(prev=> prev.includes(h)? prev.filter(x=>x!==h): [...prev,h].sort((a,b)=>a-b));

  const buildTimeRangesFromHours=()=>{
    if(hourStage.length===0) return [] as {start:string; end:string;}[];
    const sorted = [...hourStage].sort((a,b)=> a-b);
    const ranges: {start:string; end:string;}[] = [];
    let rangeStart = sorted[0];
    let prev = sorted[0];
    for(let i=1;i<sorted.length;i++){
      if(sorted[i] === prev+1){ prev = sorted[i]; continue; }
      ranges.push({ start: toHHMM(rangeStart), end: toHHMM(prev+1) });
      rangeStart = sorted[i]; prev = sorted[i];
    }
    ranges.push({ start: toHHMM(rangeStart), end: toHHMM(prev+1) });
    return ranges;
  };

  const toHHMM=(h:number)=> (h<10? '0'+h: ''+h)+':00';

  const stageRule=()=> {
    if(!startDate||!endDate) return Alert.alert('Dates','Provide start & end');
    if(!action) return Alert.alert('Action','Choose Close or Price');
    if(action==='PRICE' && !price) return Alert.alert('Price','Enter price');
    const tr = timeRanges.length? timeRanges : buildTimeRangesFromHours();
    if(tr.length===0) return Alert.alert('Hours','Select hours or add a time range');
    const rule = { action, price: action==='PRICE'? Number(price): undefined, date_start:startDate, date_end:endDate, days_of_week: daysToMask(selectedDays), time_ranges: tr, exclusions: excluded };
    setPendingRules(r=> [...r, rule]);
    // reset staging hours & ranges
    setHourStage([]); setTimeRanges([]); setAction(undefined); setPrice('');
  };

  const submit= async ()=> {
    if(pendingRules.length===0) return Alert.alert('Nothing','No rules to submit');
    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('authToken');
      if(!token) return Alert.alert('Auth','Missing token');
      await axios.post(`${API_BASE_URL}/owner/slot-rules`, { rules: pendingRules }, { headers:{ Authorization:`Bearer ${token}` }});
      Alert.alert('Success', `Created ${pendingRules.length} rules`);
      setPendingRules([]);
    } catch(e:any){ Alert.alert('Error', e.response?.data?.error || e.message); } finally { setSubmitting(false); }
  };

  const removePending=(idx:number)=> setPendingRules(r=> r.filter((_,i)=> i!==idx));

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Custom Rules Builder</Text>
      <Text style={styles.label}>Date Range</Text>
      <View style={styles.row}> 
        <TextInput style={styles.input} placeholder='Start YYYY-MM-DD' value={startDate} onChangeText={setStartDate} />
        <TextInput style={styles.input} placeholder='End YYYY-MM-DD' value={endDate} onChangeText={setEndDate} />
      </View>
      <Text style={styles.label}>Days</Text>
      <View style={styles.rowWrap}>
        {dayNames.map((d,i)=> (
          <TouchableOpacity key={d} style={[styles.chip, selectedDays.includes(i+1) && styles.chipActive]} onPress={()=> toggleDay(i+1)}>
            <Text style={styles.chipText}>{d}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.label}>Hours</Text>
      <View style={styles.rowWrap}>
        {HOURS.map(h=> (
          <TouchableOpacity key={h} style={[styles.hourBox, hourStage.includes(h) && styles.hourSelected]} onPress={()=> toggleHour(h)}>
            <Text style={styles.hourText}>{hourLabel(h)}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.rowWrap}>
        {presets.map(p=> (
          <TouchableOpacity key={p.label} style={styles.presetBtn} onPress={()=> {
            // convert preset ranges into hours selection
            const hours:number[] = [];
            p.ranges.forEach(r=> {
              const sh = parseInt(r.start.split(':')[0],10); const eh = parseInt(r.end.split(':')[0],10);
              for(let x=sh; x<eh; x++) hours.push(x);
            });
            setHourStage(hours);
          }}>
            <Text style={styles.presetText}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.label}>Action</Text>
      <View style={styles.rowWrap}>
        <TouchableOpacity style={[styles.chip, action==='CLOSE' && styles.chipActive]} onPress={()=> setAction(a=> a==='CLOSE'? undefined:'CLOSE')}><Text style={styles.chipText}>Close</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.chip, action==='PRICE' && styles.chipActive]} onPress={()=> setAction(a=> a==='PRICE'? undefined:'PRICE')}><Text style={styles.chipText}>Price</Text></TouchableOpacity>
      </View>
      {action==='PRICE' && (
        <View style={styles.row}> 
          <TextInput style={styles.input} placeholder='₹ Price' value={price} onChangeText={setPrice} keyboardType='numeric' />
        </View>
      )}
      <TouchableOpacity style={styles.stageBtn} onPress={stageRule}>
        <Text style={styles.stageBtnText}>Stage Rule</Text>
      </TouchableOpacity>
      {pendingRules.length>0 && (
        <View style={{marginTop:20}}>
          <Text style={styles.label}>Pending Rules ({pendingRules.length})</Text>
          {pendingRules.map((r,i)=> (
            <View key={i} style={styles.pendingRuleRow}>
              <Text style={styles.pendingRuleText}>{r.action} {r.price? '₹'+r.price:''} {r.date_start}→{r.date_end} hrs:{r.time_ranges.map((tr:any)=> tr.start+'-'+tr.end).join(',')}</Text>
              <TouchableOpacity onPress={()=> removePending(i)}><Text style={{color:'#d32f2f'}}>X</Text></TouchableOpacity>
            </View>
          ))}
        </View>
      )}
      <TouchableOpacity disabled={submitting} style={[styles.submitBtn, submitting && {opacity:0.5}]} onPress={submit}>
        <Text style={styles.submitText}>{submitting? 'Submitting...':'Apply & Save'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container:{ padding:16 },
  title:{ fontSize:22, fontWeight:'700', marginBottom:12 },
  label:{ fontSize:14, fontWeight:'600', marginTop:18 },
  row:{ flexDirection:'row', gap:8, marginTop:8 },
  rowWrap:{ flexDirection:'row', flexWrap:'wrap', gap:8, marginTop:8 },
  input:{ flex:1, borderWidth:1, borderColor:'#ccc', borderRadius:8, paddingHorizontal:10, height:40 },
  chip:{ backgroundColor:'#f2f2f2', paddingHorizontal:12, paddingVertical:6, borderRadius:18, borderWidth:1, borderColor:'#d0d0d0' },
  chipActive:{ backgroundColor:'#1976d2', borderColor:'#1976d2' },
  chipText:{ fontSize:12, fontWeight:'600', color:'#000' },
  hourBox:{ width:60, height:36, borderRadius:6, backgroundColor:'#eee', justifyContent:'center', alignItems:'center' },
  hourSelected:{ backgroundColor:'#1976d2' },
  hourText:{ fontSize:11, color:'#000' },
  presetBtn:{ backgroundColor:'#37474f', paddingHorizontal:10, paddingVertical:6, borderRadius:14 },
  presetText:{ color:'#fff', fontSize:11, fontWeight:'600' },
  stageBtn:{ marginTop:20, backgroundColor:'#455a64', paddingVertical:12, borderRadius:10, alignItems:'center' },
  stageBtnText:{ color:'#fff', fontWeight:'700' },
  pendingRuleRow:{ flexDirection:'row', justifyContent:'space-between', alignItems:'center', backgroundColor:'#fafafa', padding:8, borderRadius:8, marginTop:6, borderWidth:1, borderColor:'#eee' },
  pendingRuleText:{ fontSize:11, flex:1, paddingRight:8 },
  submitBtn:{ marginTop:30, backgroundColor:'#2e7d32', paddingVertical:14, borderRadius:10, alignItems:'center' },
  submitText:{ color:'#fff', fontWeight:'700', fontSize:16 }
});

export default CustomRulesBuilder;
