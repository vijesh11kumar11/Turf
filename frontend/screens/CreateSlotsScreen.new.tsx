import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE_URL } from '../config/env';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

const DURATIONS = [30,60,120];
const HOURS = Array.from({length:24},(_,i)=>i);

const hourLabel12 = (h:number) => {
  const period = h < 12 ? 'AM' : 'PM';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12} ${period}`;
};

const CreateSlotsScreen: React.FC = () => {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [mode,setMode] = useState<'today'|'tomorrow'|'week'|'custom'>('today');
  const [startDate,setStartDate] = useState('');
  const [endDate,setEndDate] = useState('');
  const [durations,setDurations] = useState<number[]>([30,60,120]);
  const [eveningCutoff,setEveningCutoff] = useState('18:00');
  const [closeHours,setCloseHours] = useState<number[]>([]);
  const [singleDayPricing,setSingleDayPricing] = useState<{[k:string]:string}>({ '30':'500','60':'900','120':'1500' });
  const emptyTier = { '30':'','60':'','120':'' };
  const [patternPricing,setPatternPricing] = useState<any>({
    weekday:{ day:{...emptyTier}, evening:{...emptyTier}},
    weekend:{ day:{...emptyTier}, evening:{...emptyTier}}
  });
  const [submitting,setSubmitting] = useState(false);
  const [showManage,setShowManage] = useState(false);
  // Legacy manageRanges placeholder kept for non-week custom future use
  const [manageRanges] = useState<Array<{fromDay:number;toDay:number;fromHour:number;toHour:number;prices:any;close?:boolean}>>([]);
  type WeekRange = { id:string; startDate:string; endDate:string };
  const [weekRanges,setWeekRanges] = useState<WeekRange[]>([]);

  const toggleDuration=(d:number)=>{
    setDurations(prev=> prev.includes(d)? prev.filter(x=>x!==d): [...prev,d].sort((a,b)=>a-b));
  };
  const toggleCloseHour=(h:number)=>{
    setCloseHours(prev=> prev.includes(h)? prev.filter(x=>x!==h): [...prev,h].sort((a,b)=>a-b));
  };
  const updateSingle=(k:string,v:string)=> setSingleDayPricing(p=>({...p,[k]:v}));
  const updatePattern=(dayType:'weekday'|'weekend', band:'day'|'evening', k:string, v:string)=>{
    setPatternPricing((p:any)=> ({...p,[dayType]:{...p[dayType],[band]:{...p[dayType][band],[k]:v}}}));
  };

  // Week helpers
  const parsedStart = (()=> { if(!startDate) return null; const d = new Date(startDate); return isNaN(d.getTime())? null: d; })();
  const computedWeekEnd = (()=> { if(!parsedStart) return ''; const d = new Date(parsedStart); d.setDate(d.getDate()+6); return d.toISOString().slice(0,10); })();
  const startDayName = parsedStart? parsedStart.toLocaleDateString(undefined,{ weekday:'long'}) : '';
  const endDayName = (()=> { if(!parsedStart) return ''; const d = new Date(parsedStart); d.setDate(d.getDate()+6); return d.toLocaleDateString(undefined,{ weekday:'long'}); })();
  const weekDates = (()=> {
    if(!parsedStart) return [] as Array<{date:string; label:string; dow:number}>;
    return Array.from({length:7},(_,i)=> { const d = new Date(parsedStart); d.setDate(d.getDate()+i); return { date: d.toISOString().slice(0,10), label: d.toLocaleDateString(undefined,{ weekday:'short'}), dow:d.getDay() }; });
  })();

  // Initialize/clamp weekRanges on startDate change
  React.useEffect(()=> {
    if(mode==='week' && parsedStart){
  const weekStart = parsedStart!; const weekEnd = new Date(computedWeekEnd);
      setWeekRanges(prev => {
        const adjusted = prev.map(r=> {
          let s = new Date(r.startDate); let e = new Date(r.endDate);
          if(isNaN(s.getTime()) || s < weekStart) s = new Date(weekStart);
          if(isNaN(e.getTime()) || e > weekEnd) e = new Date(weekEnd);
          if(e < s) e = new Date(s);
          return { ...r, startDate:s.toISOString().slice(0,10), endDate:e.toISOString().slice(0,10) };
        });
        if(adjusted.length===0) return [{ id:'wr1', startDate, endDate: computedWeekEnd }];
        return adjusted;
      });
    } else if(mode!=='week') {
      setWeekRanges([]);
    }
  },[mode,startDate]);

  const rangesOverlap = (a:WeekRange,b:WeekRange) => !(new Date(a.endDate) < new Date(b.startDate) || new Date(b.endDate) < new Date(a.startDate));
  const overlapAny = (cand:WeekRange, ignoreId?:string) => weekRanges.some(r=> r.id!==ignoreId && rangesOverlap(cand,r));

  const updateWeekRange = (id:string, which:'start'|'end', value:string) => {
    if(value.length>10) return;
    setWeekRanges(prev => prev.map(r=> {
      if(r.id!==id) return r;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) return r;
      if(!parsedStart) return r;
      const weekStart = parsedStart; const weekEnd = new Date(computedWeekEnd);
      let start = which==='start'? value : r.startDate;
      let end = which==='end'? value : r.endDate;
      const sDate = new Date(start); const eDate = new Date(end);
      if(sDate < weekStart || sDate > weekEnd || eDate < weekStart || eDate > weekEnd || eDate < sDate) return r;
      const cand = { ...r, startDate:start, endDate:end };
      if(overlapAny(cand,id)) { Alert.alert('Overlap','Range overlaps existing'); return r; }
      return cand;
    }));
  };

  const selectDayChip = (id:string, which:'start'|'end', date:string) => updateWeekRange(id,which,date);

  const addWeekRange = () => {
    if(!parsedStart) return;
    const weekStart = parsedStart; const weekEnd = new Date(computedWeekEnd);
    const sorted = [...weekRanges].sort((a,b)=> a.startDate.localeCompare(b.startDate));
    let cursor = new Date(weekStart);
    for(const r of sorted){
      const rs = new Date(r.startDate);
      if(cursor < rs){
        const id='wr'+(weekRanges.length+1);
        const start = cursor.toISOString().slice(0,10);
        const end = new Date(rs.getTime()-86400000);
        const endStr = end>=cursor? end.toISOString().slice(0,10): start;
        setWeekRanges(prev=> [...prev,{ id, startDate:start, endDate:endStr }]);
        return;
      }
      const re = new Date(r.endDate);
      cursor = new Date(re.getTime()+86400000);
    }
    if(cursor <= weekEnd){
      const id='wr'+(weekRanges.length+1);
      setWeekRanges(prev=> [...prev,{ id, startDate:cursor.toISOString().slice(0,10), endDate: weekEnd.toISOString().slice(0,10) }]);
    } else {
      Alert.alert('Full','All days already covered');
    }
  };
  const removeWeekRange = (id:string) => setWeekRanges(prev=> prev.filter(r=> r.id!==id));

  const submit = async () => {
    try {
      setSubmitting(true);
      const token = await AsyncStorage.getItem('authToken');
      if(!token){ Alert.alert('Auth','Missing token'); return; }
      const body:any = { mode };
      if(mode==='week'){
        body.durations = [60,120];
        body.eveningCutoff = '18:00';
        body.closeHours = [];
      } else {
        body.durations = durations;
        body.eveningCutoff = eveningCutoff;
        body.closeHours = closeHours;
      }
      if(mode==='custom'){ if(!startDate||!endDate){ Alert.alert('Validation','Provide start and end date (YYYY-MM-DD)'); return; } body.startDate=startDate; body.endDate=endDate; }
      if(mode==='week'){ if(!startDate){ Alert.alert('Validation','Provide start date (YYYY-MM-DD) for week generation'); return; } body.startDate=startDate; }
      if(mode==='today'||mode==='tomorrow') body.singleDayPricing = singleDayPricing; else body.patternPricing = patternPricing;
      if(mode==='week' && weekRanges.length){
        body.manageRanges = weekRanges.map(r=> ({ fromDayIndex:new Date(r.startDate).getDay(), toDayIndex:new Date(r.endDate).getDay(), fromHour:0, toHour:24, prices:{}, close:false }));
      }
      await axios.post(`${API_BASE_URL}/owner/slots/generate`, body, { headers:{ Authorization:`Bearer ${token}` }});
      Alert.alert('Success','Slots generated');
      nav.goBack();
    } catch(e:any){ Alert.alert('Error', e.response?.data?.error|| e.message); } finally { setSubmitting(false); }
  };

  const discountInfo = () => {
    const p30 = parseFloat(singleDayPricing['30']||'0');
    const p60 = parseFloat(singleDayPricing['60']||'0');
    const p120 = parseFloat(singleDayPricing['120']||'0');
    let lines:string[]=[];
    if(p30 && p60 && p60 < p30*2) lines.push(`1h: instead of ${p30*2} now ${p60}`);
    if(p30 && p120 && p120 < p30*4) lines.push(`2h: instead of ${p30*4} now ${p120}`);
    else if(p60 && p120 && p120 < p60*2) lines.push(`2h: instead of ${p60*2} now ${p120}`);
    return lines.join(' | ');
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Create Slots</Text>
      <Text style={styles.label}>Mode</Text>
      <View style={styles.rowWrap}>
        {['today','tomorrow','week','custom'].map(m=> (
          <TouchableOpacity key={m} style={[styles.modeBtn, mode===m && styles.modeBtnActive]} onPress={()=> setMode(m as any)}>
            <Text style={styles.modeText}>{m}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {(mode==='custom'||mode==='week') && (
        <View style={styles.row}>
          <TextInput style={styles.input} placeholder='Start YYYY-MM-DD' value={startDate} onChangeText={setStartDate}/>
          {mode==='custom' && <TextInput style={styles.input} placeholder='End YYYY-MM-DD' value={endDate} onChangeText={setEndDate}/>}
          {mode==='week' && (
            <TextInput editable={false} style={[styles.input,{backgroundColor:'#e9ecef'}]} placeholder='End (auto)' value={computedWeekEnd} />
          )}
        </View>
      )}
      {mode==='week' && parsedStart && (
        <View style={{marginTop:8}}>
          <Text style={{fontSize:12,fontWeight:'600'}}>Week Range: {startDate} ({startDayName}) to {computedWeekEnd} ({endDayName})</Text>
        </View>
      )}
      <View style={{marginTop:12, flexDirection:'row', justifyContent:'flex-end'}}>
        <TouchableOpacity onPress={()=> setShowManage(s=>!s)} style={styles.manageBtn}>
          <Text style={styles.manageBtnText}>{showManage? 'Hide Manage':'Manage'}</Text>
        </TouchableOpacity>
      </View>
      {mode!=='week' && (
        <>
          <Text style={styles.label}>Durations</Text>
          <View style={styles.rowWrap}>
            {DURATIONS.map(d=> (
              <TouchableOpacity key={d} style={[styles.chip, durations.includes(d) && styles.chipActive]} onPress={()=> toggleDuration(d)}>
                <Text style={styles.chipText}>{d}m</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.label}>Evening Cutoff (HH:MM)</Text>
          <TextInput style={styles.input} value={eveningCutoff} onChangeText={setEveningCutoff} />
          <Text style={styles.label}>Closed Hours (tap to toggle)</Text>
          <View style={styles.rowWrap}>
            {HOURS.map(h=> (
              <TouchableOpacity key={h} style={[styles.hourBox, closeHours.includes(h)&& styles.hourBoxClosed]} onPress={()=> toggleCloseHour(h)}>
                <Text style={styles.hourText}>{hourLabel12(h)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      {(mode==='today'||mode==='tomorrow') && (
        <View style={styles.section}>
          <Text style={styles.subTitle}>Single Day Pricing (₹)</Text>
          {DURATIONS.map(d=> (
            <View key={d} style={styles.row}> 
              <Text style={styles.rowLabel}>{d}m</Text>
              <TextInput keyboardType='numeric' style={styles.input} value={singleDayPricing[String(d)]} onChangeText={(v)=> updateSingle(String(d),v)}/>
            </View>
          ))}
          <Text style={styles.discountLine}>{discountInfo()}</Text>
        </View>
      )}

      {!(mode==='today'||mode==='tomorrow') && mode!=='week' && (
        <View style={styles.section}>
          <Text style={styles.subTitle}>Pattern Pricing (₹)</Text>
          {(['weekday','weekend'] as const).map(dayType => (
            <View key={dayType} style={{marginBottom:12}}>
              <Text style={styles.patternHeader}>{dayType.toUpperCase()}</Text>
              {(['day','evening'] as const).map(band=> (
                <View key={band} style={styles.patternBlock}>
                  <Text style={styles.patternBand}>{band}</Text>
                  {DURATIONS.map(d=> (
                    <View key={d} style={styles.row}> 
                      <Text style={styles.rowLabel}>{d}m</Text>
                      <TextInput keyboardType='numeric' style={styles.input} value={patternPricing[dayType][band][String(d)]} onChangeText={(v)=> updatePattern(dayType,band,String(d),v)}/>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          ))}
        </View>
      )}

      {showManage && mode==='week' && (
        <View style={[styles.section,{backgroundColor:'#fafafa'}]}>
          <Text style={styles.subTitle}>Manage (Week Day Ranges)</Text>
          <Text style={{fontSize:12}}>Week: {startDate} to {computedWeekEnd}</Text>
          {weekRanges.map(r=> (
            <View key={r.id} style={{marginTop:12, borderWidth:1, borderColor:'#ddd', padding:10, borderRadius:10}}>
              <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
                <Text style={{fontWeight:'700'}}>Range {r.startDate} → {r.endDate}</Text>
                <TouchableOpacity onPress={()=> removeWeekRange(r.id)} style={[styles.chip,{backgroundColor:'#d32f2f',borderColor:'#d32f2f'}]}><Text style={[styles.chipText,{color:'#fff'}]}>X</Text></TouchableOpacity>
              </View>
              <Text style={{fontSize:11, marginTop:4}}>Select start & end days (no overlaps).</Text>
              <Text style={styles.patternHeader}>Start</Text>
              <View style={styles.rowWrap}>
                {weekDates.map(d=> (
                  <TouchableOpacity key={d.date} onPress={()=> selectDayChip(r.id,'start',d.date)} style={[styles.chip, r.startDate===d.date && styles.chipActive]}><Text style={styles.chipText}>{d.label}</Text></TouchableOpacity>
                ))}
              </View>
              <Text style={[styles.patternHeader,{marginTop:8}]}>End</Text>
              <View style={styles.rowWrap}>
                {weekDates.map(d=> (
                  <TouchableOpacity key={d.date} onPress={()=> selectDayChip(r.id,'end',d.date)} style={[styles.chip, r.endDate===d.date && styles.chipActive]}><Text style={styles.chipText}>{d.label}</Text></TouchableOpacity>
                ))}
              </View>
              <View style={styles.row}>
                <TextInput value={r.startDate} onChangeText={v=> updateWeekRange(r.id,'start',v)} style={styles.input} placeholder='Start YYYY-MM-DD' />
                <TextInput value={r.endDate} onChangeText={v=> updateWeekRange(r.id,'end',v)} style={styles.input} placeholder='End YYYY-MM-DD' />
              </View>
            </View>
          ))}
          <TouchableOpacity onPress={addWeekRange} style={[styles.chip,{marginTop:14, backgroundColor:'#1976d2', borderColor:'#1976d2'}]}><Text style={{color:'#fff', fontWeight:'600'}}>+ Add Range</Text></TouchableOpacity>
          <Text style={{fontSize:11,color:'#555',marginTop:6}}>Create multiple separate ranges (e.g. Mon-Wed, Fri-Sat). Overlaps blocked automatically.</Text>
        </View>
      )}

      <TouchableOpacity disabled={submitting} style={[styles.submitBtn, submitting && {opacity:0.6}]} onPress={submit}>
        <Text style={styles.submitText}>{submitting? 'Submitting...' : 'Generate Slots'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container:{ padding:16, backgroundColor:'#f5f6f7' },
  title:{ fontSize:22, fontWeight:'700', marginBottom:12 },
  label:{ fontSize:14, fontWeight:'600', marginTop:16 },
  rowWrap:{ flexDirection:'row', flexWrap:'wrap', gap:8, marginTop:8 },
  modeBtn:{ backgroundColor:'#ffffff', borderWidth:1, borderColor:'#cfd8dc', paddingVertical:6, paddingHorizontal:12, borderRadius:20 },
  modeBtnActive:{ backgroundColor:'#1976d2', borderColor:'#1976d2' },
  modeText:{ color:'#000', fontWeight:'600', textTransform:'capitalize' },
  input:{ flex:1, borderWidth:1, borderColor:'#ccc', borderRadius:8, paddingHorizontal:10, marginTop:8, backgroundColor:'#fff', height:40 },
  row:{ flexDirection:'row', alignItems:'center', gap:8, marginTop:8 },
  chip:{ backgroundColor:'#ffffff', borderWidth:1, borderColor:'#cfd8dc', paddingVertical:6, paddingHorizontal:10, borderRadius:16 },
  chipActive:{ backgroundColor:'#3498db', borderColor:'#3498db' },
  chipText:{ color:'#000', fontWeight:'600' },
  hourBox:{ width:64, height:36, borderRadius:6, backgroundColor:'#eee', justifyContent:'center', alignItems:'center', marginBottom:6 },
  hourBoxClosed:{ backgroundColor:'#d32f2f' },
  hourText:{ color:'#000', fontSize:12 },
  section:{ backgroundColor:'#fff', marginTop:20, padding:12, borderRadius:12 },
  subTitle:{ fontSize:16, fontWeight:'700', marginBottom:6 },
  rowLabel:{ width:50, fontWeight:'600' },
  patternHeader:{ fontSize:15, fontWeight:'700' },
  patternBlock:{ backgroundColor:'#f1f1f1', padding:8, borderRadius:8, marginTop:6 },
  patternBand:{ fontWeight:'600', marginBottom:4, textTransform:'capitalize' },
  discountLine:{ marginTop:8, fontSize:12, color:'#2e7d32', fontWeight:'600' },
  submitBtn:{ marginTop:30, backgroundColor:'#1976d2', paddingVertical:14, borderRadius:10, alignItems:'center' },
  submitText:{ color:'#fff', fontWeight:'700', fontSize:16 },
  manageBtn:{ backgroundColor:'#455a64', paddingHorizontal:16, paddingVertical:8, borderRadius:20 },
  manageBtnText:{ color:'#fff', fontWeight:'600', fontSize:14 }
});

export default CreateSlotsScreen;
