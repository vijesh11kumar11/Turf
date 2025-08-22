import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, TextInput, Alert, Platform } from 'react-native';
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

// Format staged rule preview
const formatRulePreview = (r:{ action:'CLOSE'|'PRICE'; price?:number; date_start:string; date_end:string; days:number[]; timeRanges:{start:string; end:string;}[] }) => {
  const dayNames = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const dayLabel = (()=> {
    if(r.days.length===7) return 'All Days';
    const wk = r.days.filter(d=> d<=5).length===5;
    const we = r.days.includes(6)&& r.days.includes(7) && r.days.length===2;
    if(wk && we) return 'All Days';
    if(wk && !we && r.days.length===5) return 'Weekdays';
    if(we && !wk) return 'Weekend';
    return r.days.map(d=> dayNames[d-1]).join(',');
  })();
  const ranges = r.timeRanges.map(tr=> tr.start.replace(':00','')+'-'+tr.end.replace(':00','')).join(' • ');
  return `${r.date_start===r.date_end? r.date_start : `${r.date_start}→${r.date_end}`} • ${dayLabel} • ${ranges} • ${r.action}${r.action==='PRICE' && r.price? ' ₹'+r.price:''}`;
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
  type HourState = { close?: boolean; prices?: { [k:string]: string } };
  type WeekRange = { id:string; startDate:string; endDate:string; hourStates: { [hour:number]: HourState }; draftPrice60?: string; draftPrice120?: string; locked?: boolean };
  const [weekRanges,setWeekRanges] = useState<WeekRange[]>([]);
  const [activeRangeId,setActiveRangeId] = useState<string|undefined>();
  const [hourEditMode,setHourEditMode] = useState<undefined|'closed'|'price'>(undefined);
  // Removed global locked; we lock per range now
  const [commitMessage,setCommitMessage] = useState('');
  // Pending (staged) hour selections before confirmation
  const [pendingHours,setPendingHours] = useState<number[]>([]);

  // ==== Custom Mode Rule Builder State (5-part plan) ====
  type CustomStagedRule = { id:string; action:'CLOSE'|'PRICE'; price?:number; date_start:string; date_end:string; days:number[]; hours:number[]; timeRanges:{start:string; end:string;}[]; exclusions:string[] };
  const [customDays,setCustomDays] = useState<number[]>([1,2,3,4,5]); // Mon-Fri default
  const [customHours,setCustomHours] = useState<number[]>([]);
  const [customAction,setCustomAction] = useState<'CLOSE'|'PRICE'|undefined>();
  const [customPrice,setCustomPrice] = useState('');
  const [customExclusions,setCustomExclusions] = useState(''); // comma-separated YYYY-MM-DD
  const [customStaged,setCustomStaged] = useState<CustomStagedRule[]>([]);
  const [existingRules,setExistingRules] = useState<any[]>([]); // fetched for conflict display
  const [customConflicts,setCustomConflicts] = useState<any[]>([]);
  const [editingRuleId,setEditingRuleId] = useState<string|undefined>();
  const [retainLastPrice,setRetainLastPrice] = useState<boolean>(true);
  const [customSuccess,setCustomSuccess] = useState('');
  const [showCustomRules,setShowCustomRules] = useState(false);
  const [expandedRules,setExpandedRules] = useState<string[]>([]); // existing rules detail toggle
  const [focusRuleId,setFocusRuleId] = useState<string|undefined>(); // highlight a rule after conflict
  const [lockOverride,setLockOverride] = useState(false); // when true ignore existing CLOSE rule locks
  const [bulkDeleting,setBulkDeleting] = useState(false);
  const [selectMode,setSelectMode] = useState(false); // existing rules multi-select delete mode
  const [selectedExisting,setSelectedExisting] = useState<string[]>([]);
  const loadExistingRule = (er:any) => {
  if(selectMode) return; // ignore edit while selecting
    const days:number[] = []; for(let i=0;i<7;i++){ if(er.days_of_week & (1<<i)) days.push(i+1); }
    setStartDate(er.date_start.slice(0,10)); setEndDate(er.date_end.slice(0,10)); setCustomDays(days); setCustomAction(er.action); setCustomPrice(er.price? String(er.price):''); setCustomExclusions(er.exclusions?.map((d:string)=> d.slice(0,10)).join(',')||'');
    let hours:number[]=[]; if(er.time_ranges && er.time_ranges.length){ er.time_ranges.forEach((tr:any)=> { const [sh]=tr.start.split(':').map(Number); const [eh]=tr.end.split(':').map(Number); for(let x=sh; x<eh; x++) hours.push(x); }); } else { hours=[...HOURS]; }
    setCustomHours(hours); setEditingRuleId(er._id); setLockOverride(false); (window as any)?.scrollTo?.(0,0);
  };

  useEffect(()=> { // fetch existing rules when entering custom mode
    (async()=> {
      if(mode!=='custom') return;
      try {
        const token = await AsyncStorage.getItem('authToken');
        if(!token) return;
        const res = await axios.get(`${API_BASE_URL}/owner/slot-rules`, { headers:{ Authorization:`Bearer ${token}` }});
        if(res.data?.rules) setExistingRules(res.data.rules);
      } catch(e){ /* silent */ }
    })();
  },[mode]);

  const toggleCustomDay=(d:number)=> setCustomDays(prev=> prev.includes(d)? prev.filter(x=>x!==d): [...prev,d].sort((a,b)=>a-b));
  const toggleCustomDayGroup=(group:'weekdays'|'weekend')=> {
    if(group==='weekdays'){
      const wds=[1,2,3,4,5];
      const allSelected = wds.every(d=> customDays.includes(d));
      setCustomDays(prev=> allSelected? prev.filter(d=> !wds.includes(d)) : Array.from(new Set([...prev,...wds])).sort((a,b)=>a-b));
    } else {
      const wke=[6,7];
      const allSelected = wke.every(d=> customDays.includes(d));
      setCustomDays(prev=> allSelected? prev.filter(d=> !wke.includes(d)) : Array.from(new Set([...prev,...wke])).sort((a,b)=>a-b));
    }
  };
  const toggleCustomHour=(h:number)=> setCustomHours(prev=> prev.includes(h)? prev.filter(x=>x!==h): [...prev,h].sort((a,b)=>a-b));
  const isHourLocked = (h:number)=> {
    // Unlock if editing or lockOverride from Clear All
    if(editingRuleId || lockOverride) return false;
    if(!startDate||!endDate) return false;
    return existingRules.some(er=> {
      if(er.action!=='CLOSE') return false;
      const erStart = new Date(er.date_start); const erEnd = new Date(er.date_end);
      const srStart = new Date(startDate); const srEnd = new Date(endDate);
      if(erEnd < srStart || srEnd < erStart) return false;
      const mask = er.days_of_week; const anyDay = customDays.some(d=> (mask & (1 << (d-1)))!==0);
      if(!anyDay) return false;
      if(!er.time_ranges || er.time_ranges.length===0) return true; // all day closed
      return er.time_ranges.some((tr:any)=> {
        const [sh] = tr.start.split(':').map(Number); const [eh] = tr.end.split(':').map(Number);
        return h>=sh && h<eh; });
    });
  };
  const applyHourPreset=(preset:'all'|'peak'|'morning'|'offpeak')=> {
    let hours:number[]=[];
    if(preset==='all') hours = [...HOURS];
    else if(preset==='peak') hours = HOURS.filter(h=> h>=18 && h<22); // 6PM-10PM (18-21)
    else if(preset==='morning') hours = HOURS.filter(h=> h>=6 && h<10); // 6AM-10AM (6-9)
    else if(preset==='offpeak') hours = HOURS.filter(h=> (h>=0 && h<6) || (h>=10 && h<18) || (h>=22));
    const currentSig = [...customHours].sort((a,b)=>a-b).join(',');
    const newSig = [...hours].sort((a,b)=>a-b).join(',');
    if(currentSig === newSig){
      // Toggle off if already exactly selected
      setCustomHours([]);
    } else {
      setCustomHours(hours);
    }
  };
  const buildRangesFromHours=(hours:number[])=> {
    if(!hours.length) return [] as {start:string; end:string;}[];
    const sorted=[...hours].sort((a,b)=>a-b);
    const ranges: {start:string; end:string;}[]=[];
    let rs=sorted[0]; let prev=sorted[0];
    for(let i=1;i<sorted.length;i++){
      if(sorted[i]===prev+1){ prev=sorted[i]; continue; }
      ranges.push({ start: (rs<10?`0${rs}`:rs)+':00', end: ((prev+1)<10?`0${prev+1}`:prev+1)+':00' });
      rs=sorted[i]; prev=sorted[i];
    }
    ranges.push({ start: (rs<10?`0${rs}`:rs)+':00', end: ((prev+1)<10?`0${prev+1}`:prev+1)+':00' });
    return ranges;
  };
  const stageCustomRule = async () => {
    if(!startDate||!endDate){ Alert.alert('Dates','Provide start & end date'); return; }
    if(!/^\d{4}-\d{2}-\d{2}$/.test(startDate)||!/^\d{4}-\d{2}-\d{2}$/.test(endDate)){ Alert.alert('Dates','Invalid date format'); return; }
    if(new Date(startDate) > new Date(endDate)){ Alert.alert('Dates','Start cannot be after End'); return; }
    if(!customAction){ Alert.alert('Action','Select Close or Price'); return; }
    if(customAction==='PRICE' && !customPrice.trim()){ Alert.alert('Price','Enter price'); return; }
    if(customDays.length===0){ Alert.alert('Days','Select at least one day'); return; }
    if(customHours.length===0){ Alert.alert('Hours','Select hours or use a shortcut'); return; }
    // Exclusions validation
    let exclusionRaw = customExclusions.split(',').map(s=> s.trim()).filter(Boolean);
    const exclusionsOutside:string[]=[]; const validExclusions:string[]=[];
    exclusionRaw.forEach(d=> { if(/^\d{4}-\d{2}-\d{2}$/.test(d)){ if(new Date(d) < new Date(startDate) || new Date(d) > new Date(endDate)) exclusionsOutside.push(d); else validExclusions.push(d);} });
    if(exclusionsOutside.length){ Alert.alert('Exclusions',`Ignored outside range: ${exclusionsOutside.join(', ')}`); }
    const ranges=buildRangesFromHours(customHours);
    // Conflict prevention BEFORE staging: check against existing saved rules (excluding one being edited) and previously staged rules
    const maskNew = maskFromDays(customDays);
    const toMin=(t:string)=> { const [H,M]=t.split(':').map(Number); return H*60+M; };
    const timeOverlapFast=(a:{start:string; end:string;}, b:{start:string; end:string;})=> toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end);
    const dateOverlap=(aS:string,aE:string,bS:string,bE:string)=> !(new Date(aE) < new Date(bS) || new Date(bE) < new Date(aS));
    // Against existing saved rules
    for(let i=0;i<existingRules.length;i++){
      const er = existingRules[i];
      if(editingRuleId && er._id===editingRuleId) continue; // ignore self while editing
      if(!dateOverlap(startDate,endDate,er.date_start,er.date_end)) continue;
      if((er.days_of_week & maskNew)===0) continue;
      // time check: if either side all-day treat as overlap
      const erRanges = (er.time_ranges && er.time_ranges.length)? er.time_ranges : [{start:'00:00', end:'24:00'}];
      const newRanges = ranges.length? ranges : [{start:'00:00', end:'24:00'}];
      const any = erRanges.some((tr:any)=> newRanges.some(rg=> timeOverlapFast(tr,rg)));
      if(any){
        Alert.alert(
          'Conflict',
          `Overlaps existing rule #${i+1}. What do you want to do?`,
          [
            { text:'View', onPress:()=> { setExpandedRules(prev=> prev.includes(er._id)? prev: [...prev,er._id]); setFocusRuleId(er._id); setTimeout(()=> (document?.getElementById?.('rule-'+er._id)?.scrollIntoView?.({behavior:'smooth'})), 50); } },
            { text:'Edit Rule', onPress:()=> { setExpandedRules(prev=> prev.includes(er._id)? prev: [...prev,er._id]); setFocusRuleId(er._id); loadExistingRule(er); } },
            { text:'Cancel', style:'cancel' }
          ]
        );
        return; }
    }
    // Against already staged (excluding editing target)
    for(let j=0;j<customStaged.length;j++){
      const sr = customStaged[j];
      if(editingRuleId && sr.id===editingRuleId) continue;
      if(!dateOverlap(startDate,endDate,sr.date_start,sr.date_end)) continue;
      const srMask = maskFromDays(sr.days);
      if((srMask & maskNew)===0) continue;
      const srRanges = sr.timeRanges.length? sr.timeRanges : [{start:'00:00', end:'24:00'}];
      const newRanges2 = ranges.length? ranges : [{start:'00:00', end:'24:00'}];
      const any2 = srRanges.some(r1=> newRanges2.some(r2=> timeOverlapFast(r1,r2)));
      if(any2){
        const conflicted = sr;
        Alert.alert(
          'Conflict',
          `Overlaps staged rule #${j+1}.`,
          [
            { text:'Edit That', onPress:()=> { editStaged(conflicted.id); setFocusRuleId(conflicted.id); } },
            { text:'View', onPress:()=> { setFocusRuleId(conflicted.id); } },
            { text:'Cancel', style:'cancel' }
          ]
        );
        return; }
    }
    // Duplicate signature prevention
    const signature = JSON.stringify({ ds:startDate, de:endDate, days:[...customDays].join('-'), hours:[...customHours].join('-'), act:customAction, p: customAction==='PRICE'? customPrice.trim():'' });
    const exists = customStaged.some(r=> JSON.stringify({ ds:r.date_start, de:r.date_end, days:[...r.days].join('-'), hours:[...r.hours].join('-'), act:r.action, p: r.action==='PRICE'? (r.price||'').toString():'' }) === signature && (!editingRuleId || r.id!==editingRuleId));
    if(exists){ Alert.alert('Duplicate','An identical rule is already staged'); return; }
    // Week conflict detection: fetch owner slots and see if any slot date overlaps + hour overlaps
    try {
      const token = await AsyncStorage.getItem('authToken');
      if(token){
        const resp = await axios.get(`${API_BASE_URL}/owner/slots`, { headers:{ Authorization:`Bearer ${token}` }});
        if(Array.isArray(resp.data?.slots)){
          const slots = resp.data.slots;
          const conflictSlot = slots.find((s:any)=> {
            const st = new Date(s.startTime);
            const dStr = st.toISOString().slice(0,10);
            if(dStr < startDate || dStr > endDate) return false;
            const dow = (st.getUTCDay()+6)%7 +1; // convert to 1..7 Mon..Sun
            if(!customDays.includes(dow)) return false;
            const hour = st.getUTCHours();
            return customHours.includes(hour);
          });
          if(conflictSlot){
            Alert.alert('Week Conflict','Some selected hours already managed by generated week slots. Adjust or remove overlap.');
            return;
          }
        }
      }
    } catch(e){ /* silent network fail */ }
    const rule:CustomStagedRule={ id: editingRuleId || ('csr'+(customStaged.length+1)), action:customAction, price: customAction==='PRICE'? parseFloat(customPrice): undefined, date_start:startDate, date_end:endDate, days:[...customDays], hours:[...customHours], timeRanges:ranges, exclusions: validExclusions };
    let next:CustomStagedRule[] = customStaged;
    if(editingRuleId){
      const idx = customStaged.findIndex(r=> r.id===editingRuleId);
      if(idx>=0){
        next = customStaged.map(r=> r.id===editingRuleId? rule: r);
      } else {
        // Editing a persisted rule not yet staged – add it
        next = [...customStaged, rule];
      }
      setEditingRuleId(undefined);
    } else {
      next = [...customStaged, rule];
    }
  setCustomStaged(next); // conflicts no longer displayed; we prevent before staging
  setLockOverride(false);
  setCustomConflicts([]);
    // reset transient selections except date range & days; optionally retain price
    setCustomHours([]); setCustomAction(undefined); if(!(retainLastPrice && customAction==='PRICE')) setCustomPrice('');
    if(!retainLastPrice) setCustomPrice('');
  };
  const removeStaged=(id:string)=> { const next = customStaged.filter(r=> r.id!==id); setCustomStaged(next); computeConflicts(next); };
  const editStaged=(id:string)=> {
    const r = customStaged.find(x=> x.id===id); if(!r) return;
    setEditingRuleId(id);
    setCustomDays([...r.days]); setCustomHours([...r.hours]); setCustomAction(r.action); setCustomPrice(r.price? String(r.price):''); setCustomExclusions(r.exclusions.join(',')); setStartDate(r.date_start); setEndDate(r.date_end);
  };
  const cancelEdit=()=> {
    setEditingRuleId(undefined);
  setCustomHours([]); setCustomAction(undefined); setCustomPrice('');
  // Recompute conflicts to refresh locking after leaving edit mode
  computeConflicts(customStaged);
  };
  const deleteEditingRule= async ()=> {
    if(!editingRuleId) return;
    // If rule is only staged, just remove; if persisted call backend
    const stagedHas = customStaged.some(r=> r.id===editingRuleId);
    if(!editingRuleId.startsWith('csr')){
      try {
        const token = await AsyncStorage.getItem('authToken');
        if(token){
          await axios.delete(`${API_BASE_URL}/owner/slot-rules/${editingRuleId}`, { headers:{ Authorization:`Bearer ${token}` }});
          setExistingRules(prev=> prev.filter(r=> r._id!==editingRuleId));
        }
      } catch(e){ /* ignore delete error */ }
    }
    if(stagedHas) setCustomStaged(prev=> prev.filter(r=> r.id!==editingRuleId));
    setEditingRuleId(undefined);
    setCustomHours([]); setCustomAction(undefined); setCustomPrice('');
  computeConflicts(customStaged);
  };
  const clearAllCustom=()=> {
    Alert.alert(
      'Reset / Clear',
      'Choose what to clear.',
      [
        { text:'Cancel', style:'cancel' },
        { text:'Staged Only', onPress:()=> {
            setCustomStaged([]);
            setEditingRuleId(undefined);
            setCustomHours([]);
            setCustomAction(undefined);
            setCustomPrice('');
            setCustomExclusions('');
            setCustomDays([1,2,3,4,5]);
            setExpandedRules([]);
            setFocusRuleId(undefined);
            setCustomConflicts([]);
            setLockOverride(true);
      setSelectMode(false); setSelectedExisting([]);
          }},
  ...(existingRules.length? [{ text:'Delete Saved', style:'destructive' as const, onPress: async ()=> {
              try {
                setBulkDeleting(true);
                const token = await AsyncStorage.getItem('authToken');
                if(token){
                  // delete all existing rules in parallel
                  await Promise.all(existingRules.map(er=> axios.delete(`${API_BASE_URL}/owner/slot-rules/${er._id}`, { headers:{ Authorization:`Bearer ${token}` }}).catch(()=> null)));
                }
              } catch(e){} finally {
                setExistingRules([]);
                setCustomStaged([]);
                setEditingRuleId(undefined);
                setCustomHours([]);
                setCustomAction(undefined);
                setCustomPrice('');
                setCustomExclusions('');
                setCustomDays([1,2,3,4,5]);
                setExpandedRules([]);
                setFocusRuleId(undefined);
                setCustomConflicts([]);
                setLockOverride(true);
                setBulkDeleting(false);
        setSelectMode(false); setSelectedExisting([]);
              }
            }}] : [])
      ]
    );
  };
  const toggleExpandRule=(id:string)=> setExpandedRules(prev=> prev.includes(id)? prev.filter(x=> x!==id): [...prev,id]);
  const formatDayLabelFromMask=(mask:number)=> {
    const days:number[]=[]; for(let i=0;i<7;i++){ if(mask & (1<<i)) days.push(i+1); }
    const dayNames=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    if(days.length===7) return 'All Days';
    const wk = days.filter(d=> d<=5).length===5;
    const we = days.includes(6)&& days.includes(7) && days.length===2;
    if(wk && we) return 'All Days';
    if(wk && !we && days.length===5) return 'Weekdays';
    if(we && !wk) return 'Weekend';
    return days.map(d=> dayNames[d-1]).join(',');
  };
  const hourRangeLabel=(tr:{start:string; end:string;})=> {
    const to12=(hhmm:string)=> {
      const [H,M]=hhmm.split(':').map(Number); let h=H%12||12; const p=H<12? 'AM':'PM'; return `${h}${M?':'+M.toString().padStart(2,'0'):''} ${p}`; };
    return `${to12(tr.start)}-${to12(tr.end)}`;
  };
  const describeRule=(er:any)=> {
    const mask = er.days_of_week;
    const dayLabel = formatDayLabelFromMask(mask);
    const ranges = (er.time_ranges?.length? er.time_ranges.map((tr:any)=> hourRangeLabel(tr)).join(' • ') : 'All Day');
    const actionPart = er.action==='CLOSE'? 'Closed' : `Price ₹${er.price}`;
    // Count days covered
    let coveredDays=0; try {
      const s=new Date(er.date_start); const e=new Date(er.date_end);
      for(let d=new Date(s); d<=e; d.setDate(d.getDate()+1)){
        const dow = (d.getDay()+6)%7; // 0=Mon
        if(mask & (1<<dow)) coveredDays++;
      }
    } catch(_){}
    return `${actionPart} • ${dayLabel} • ${ranges} • ${coveredDays} day(s)`;
  };
  const toggleSelectExisting=(id:string)=> {
    setSelectedExisting(prev=> prev.includes(id)? prev.filter(x=> x!==id): [...prev,id]);
  };
  const deleteSelectedExisting= async ()=> {
    if(selectedExisting.length===0){ setSelectMode(false); return; }
    const perform = async ()=> {
      try {
        setBulkDeleting(true);
        const token = await AsyncStorage.getItem('authToken');
        if(token){
          await Promise.all(selectedExisting.map(id=> axios.delete(`${API_BASE_URL}/owner/slot-rules/${id}`, { headers:{ Authorization:`Bearer ${token}` }}).catch(err=> { console.warn('bulk delete fail', id, err?.response?.status); return null; })));
        }
      } catch(e){ console.warn('bulk delete error', e);} finally {
        setExistingRules(prev=> prev.filter(r=> !selectedExisting.includes(r._id)));
        if(selectedExisting.includes(editingRuleId||'')) cancelEdit();
        setSelectedExisting([]); setSelectMode(false); setBulkDeleting(false); setLockOverride(true);
      }
    };
    if(Platform.OS==='web'){ await perform(); return; }
    Alert.alert('Delete Selected',`Delete ${selectedExisting.length} rule(s)?`,[
      { text:'Cancel', style:'cancel' },
      { text:'Delete', style:'destructive', onPress: perform }
    ]);
  };

  const deleteSingleRule=(id:string)=> {
    const perform = async ()=> {
      try {
        setBulkDeleting(true);
        const token = await AsyncStorage.getItem('authToken');
        if(token){
          try { await axios.delete(`${API_BASE_URL}/owner/slot-rules/${id}`, { headers:{ Authorization:`Bearer ${token}` }}); } catch(e){ console.warn('single delete fail', id); }
        }
      } finally {
        setExistingRules(prev=> prev.filter(r=> r._id!==id));
        if(editingRuleId===id) cancelEdit();
        setBulkDeleting(false); setLockOverride(true);
      }
    };
    if(Platform.OS==='web'){ perform(); return; }
    Alert.alert('Delete Rule','Delete this rule?',[
      { text:'Cancel', style:'cancel' },
      { text:'Delete', style:'destructive', onPress: perform }
    ]);
  };
  const maskFromDays=(days:number[])=> days.reduce((m,d)=> m | (1 << (d-1)),0);
  const timeOverlap=(a:{start:string; end:string;}, b:{start:string; end:string;})=> {
    const toMin=(t:string)=> { const [H,M]=t.split(':').map(Number); return H*60+M; };
    return toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end);
  };
  const computeConflicts=(staged:CustomStagedRule[])=> {
    // naive compare staged rules with existing rules fetched from backend
    const conflicts:any[]=[];
    staged.forEach(sr=> {
      existingRules.forEach(er=> {
        const erStart = new Date(er.date_start); const erEnd = new Date(er.date_end);
        const srStart = new Date(sr.date_start); const srEnd = new Date(sr.date_end);
        if(erEnd < srStart || srEnd < erStart) return; // no date overlap
        const erMask = er.days_of_week;
        const srMask = maskFromDays(sr.days);
        if((erMask & srMask)===0) return; // no day overlap
        // time range overlap
        if(er.time_ranges && er.time_ranges.length){
          const anyOverlap = er.time_ranges.some((tr:any)=> sr.timeRanges.some(rg=> timeOverlap(tr, rg)));
          if(!anyOverlap) return;
        }
        conflicts.push({ stagedId: sr.id, withRule: er });
      });
    });
    setCustomConflicts(conflicts);
  };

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

  // Initialize / clamp week ranges whenever week start changes
  useEffect(()=> {
    if(mode==='week' && parsedStart){
      const weekStart = parsedStart; const weekEnd = new Date(computedWeekEnd);
      setWeekRanges(prev => {
        if(prev.length===0){
    const first:WeekRange = { id:'wr1', startDate:startDate, endDate: computedWeekEnd, hourStates:{}, locked:false };
          setActiveRangeId('wr1');
          return [first];
        }
        return prev.map(r=> {
          let s = new Date(r.startDate); let e = new Date(r.endDate);
          if(isNaN(s.getTime()) || s < weekStart) s = new Date(weekStart);
          if(s > weekEnd) s = new Date(weekStart);
          if(isNaN(e.getTime()) || e > weekEnd) e = new Date(weekEnd);
          if(e < weekStart) e = new Date(weekStart);
          if(e < s) e = new Date(s);
          return { ...r, hourStates: r.hourStates||{}, startDate:s.toISOString().slice(0,10), endDate:e.toISOString().slice(0,10) };
        });
      });
    } else if(mode!=='week') {
      setWeekRanges([]);
      setActiveRangeId(undefined);
    }
  },[mode,startDate]);

  // Re-sanitize when manage panel first shown
  useEffect(()=> {
    if(showManage && mode==='week' && parsedStart){
      const weekStart = parsedStart; const weekEnd = new Date(computedWeekEnd);
      setWeekRanges(prev => prev.map(r=> {
        let s = new Date(r.startDate); let e = new Date(r.endDate);
        if(s < weekStart || s > weekEnd) s = new Date(weekStart);
        if(e < weekStart || e > weekEnd) e = new Date(weekEnd);
        if(e < s) e = new Date(s);
        return { ...r, hourStates:r.hourStates||{}, startDate:s.toISOString().slice(0,10), endDate:e.toISOString().slice(0,10) };
      }));
    }
  },[showManage]);

  const rangesOverlap = (a:WeekRange,b:WeekRange) => !(new Date(a.endDate) < new Date(b.startDate) || new Date(b.endDate) < new Date(a.startDate));
  const overlapAny = (cand:WeekRange, ignoreId?:string) => weekRanges.some(r=> r.id!==ignoreId && rangesOverlap(cand,r));

  const updateWeekRange = (id:string, which:'start'|'end', value:string) => {
    if(value.length>10) return;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) return; // invalid format
    if(!parsedStart) return;
    const weekStart = parsedStart; const weekEnd = new Date(computedWeekEnd);
    setWeekRanges(prev => prev.map(r=> {
      if(r.id!==id) return r;
      let start = which==='start'? value : r.startDate;
      let end = which==='end'? value : r.endDate;
      const sDate = new Date(start); const eDate = new Date(end);
      if(sDate < weekStart || sDate > weekEnd || eDate < weekStart || eDate > weekEnd || eDate < sDate) return r;
      const cand = { ...r, startDate:start, endDate:end };
      if(overlapAny(cand,id)) return r;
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
  setWeekRanges(prev=> [...prev,{ id, startDate:start, endDate:endStr, hourStates:{}, locked:false }]);
        setActiveRangeId(id);
        // reset hour management UI
        setHourEditMode(undefined); setPendingHours([]); setCommitMessage('');
        return;
      }
      const re = new Date(r.endDate); cursor = new Date(re.getTime()+86400000);
    }
    if(cursor <= weekEnd){
      const id='wr'+(weekRanges.length+1);
  setWeekRanges(prev=> [...prev,{ id, startDate:cursor.toISOString().slice(0,10), endDate: weekEnd.toISOString().slice(0,10), hourStates:{}, locked:false }]);
      setActiveRangeId(id);
      setHourEditMode(undefined); setPendingHours([]); setCommitMessage('');
    }
  };
  const removeWeekRange = (id:string) => setWeekRanges(prev=> {
    const filtered = prev.filter(r=> r.id!==id);
    if(activeRangeId===id) setActiveRangeId(filtered[0]?.id);
    return filtered;
  });

  const activeRange = weekRanges.find(r=> r.id===activeRangeId);

  // Reset transient hour management state when switching active range
  useEffect(()=> {
    setPendingHours([]); setCommitMessage(''); setHourEditMode(undefined);
  },[activeRangeId]);

  // Toggle a pending hour selection (does not commit until OK confirmed)
  const togglePendingHour = (hour:number) => {
  if(!activeRange || activeRange.locked) return;
    if(!hourEditMode){ Alert.alert('Select Mode','Choose Closed or Price first'); return; }
    setPendingHours(prev => prev.includes(hour)? prev.filter(h=>h!==hour): [...prev,hour].sort((a,b)=>a-b));
  };

  const confirmCommitPending = () => {
  if(!activeRange || pendingHours.length===0 || activeRange.locked) return;
    if(!hourEditMode) return; // mode not chosen
    // Validation for price mode
    if(hourEditMode==='price'){
      const p60 = (activeRange.draftPrice60||'').trim();
      const p120 = (activeRange.draftPrice120||'').trim();
      if(!p60 && !p120){ Alert.alert('Price','Enter a price (60m or 120m) first'); return; }
    }
    setWeekRanges(prev => prev.map(r=> {
      if(r.id!==activeRange.id) return r;
      const hs = { ...r.hourStates };
      if(hourEditMode==='closed'){
        pendingHours.forEach(h=> { hs[h] = { close:true }; });
      } else {
        const p60 = (r.draftPrice60||'').trim();
        const p120 = (r.draftPrice120||'').trim();
        pendingHours.forEach(h=> { hs[h] = { prices:{ ...(p60? { '60':p60 }: {}), ...(p120? { '120':p120 }: {}) } }; });
        r.draftPrice60=''; r.draftPrice120='';
      }
      return { ...r, hourStates: hs };
    }));
    setPendingHours([]);
    if(hourEditMode==='closed') setCommitMessage('Selected hours are now CLOSED for all days in this range');
    if(hourEditMode==='price') setCommitMessage('Prices applied to selected hours');
    setTimeout(()=> setCommitMessage(''), 3500);
  };

  const cancelPending = () => setPendingHours([]);

  const updateDraftPrice = (rangeId:string, key:'draftPrice60'|'draftPrice120', value:string) => {
    setWeekRanges(prev => prev.map(r=> r.id===rangeId? { ...r, [key]: value }: r));
  };

  const clearHourStates = () => {
  if(!activeRange || activeRange.locked) return;
  setWeekRanges(prev => prev.map(r=> r.id===activeRange.id? { ...r, hourStates:{} }: r));
  };

  const submit = async () => {
    try {
      setSubmitting(true);
      const token = await AsyncStorage.getItem('authToken');
      if(!token){ Alert.alert('Auth','Missing token'); return; }
      // Custom mode uses rule engine now
      if(mode==='custom'){
        if(!startDate||!endDate){ Alert.alert('Validation','Provide start and end date'); return; }
  if(new Date(startDate) > new Date(endDate)){ Alert.alert('Validation','Start cannot be after End'); return; }
        if(customStaged.length===0){ Alert.alert('Rules','Stage at least one rule'); return; }
        const newRulesPayload:any[] = [];
        for(const r of customStaged){
          const payload = {
            action: r.action,
            price: r.action==='PRICE'? r.price: undefined,
            date_start: r.date_start,
            date_end: r.date_end,
            days_of_week: maskFromDays(r.days),
            time_ranges: r.timeRanges,
            exclusions: r.exclusions,
            priority: 20
          };
          if(r.id.startsWith('csr')){ // new temporary id
            newRulesPayload.push(payload);
          } else {
            // existing rule update
            await axios.patch(`${API_BASE_URL}/owner/slot-rules/${r.id}`, payload, { headers:{ Authorization:`Bearer ${token}` }});
          }
        }
        if(newRulesPayload.length){
          await axios.post(`${API_BASE_URL}/owner/slot-rules`, { rules: newRulesPayload }, { headers:{ Authorization:`Bearer ${token}` }});
        }
        const savedCount = customStaged.length;
        Alert.alert('Success', `Saved ${savedCount} custom rule(s)`);
        setCustomSuccess(`Saved ${savedCount} rule(s)`);
  setTimeout(()=> setCustomSuccess(''),3000);
        setCustomStaged([]); setCustomConflicts([]);
        return;
      }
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
      if(mode==='week'){
        if(!startDate){ Alert.alert('Validation','Provide start date (YYYY-MM-DD) for week generation'); return; }
        const cleaned = startDate.trim().replace(/-+/g,'-');
        if(!/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) { Alert.alert('Validation','Invalid start date format'); return; }
        body.startDate = cleaned;
      }
      if(mode==='today'||mode==='tomorrow') body.singleDayPricing = singleDayPricing; else body.patternPricing = patternPricing;
      if(mode==='week' && weekRanges.length){
        const mr:any[] = [];
        weekRanges.forEach(r=> {
          const dayFrom = new Date(r.startDate).getDay();
          const dayTo = new Date(r.endDate).getDay();
          const hours = Object.keys(r.hourStates).map(h=> parseInt(h,10)).sort((a,b)=> a-b);
          if(hours.length===0){
            mr.push({ fromDayIndex:dayFrom, toDayIndex:dayTo, fromHour:0, toHour:24, prices:{}, close:false });
          } else {
            hours.forEach(h=> {
              const st = r.hourStates[h];
              mr.push({ fromDayIndex:dayFrom, toDayIndex:dayTo, fromHour:h, toHour:h+1, prices: st.prices||{}, close: !!st.close });
            });
          }
        });
        body.manageRanges = mr;
      }
      await axios.post(`${API_BASE_URL}/owner/slots/generate`, body, { headers:{ Authorization:`Bearer ${token}` }});
      if(mode==='week'){
        // lock all existing ranges
        setWeekRanges(prev=> prev.map(r=> ({...r, locked:true})));
        Alert.alert('Saved','Week management saved. You can only edit in My Slots or add new ranges later.');
      } else {
        Alert.alert('Success','Slots generated');
        nav.goBack();
      }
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
      {mode==='week' && (
        <View style={{marginTop:12, flexDirection:'row', justifyContent:'flex-end'}}>
          <TouchableOpacity onPress={()=> setShowManage(s=>!s)} style={styles.manageBtn}>
            <Text style={styles.manageBtnText}>{showManage? 'Hide Manage':'Manage'}</Text>
          </TouchableOpacity>
        </View>
      )}
  {(mode==='today'||mode==='tomorrow') && (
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

      {/* ==== Custom Mode Rule Builder UI ==== */}
      {mode==='custom' && (
        <View style={{marginTop:20}}>
          <Text style={styles.label}>Days</Text>
          <View style={styles.rowWrap}>
            <TouchableOpacity style={[styles.chip, customDays.filter(d=> d<=5).length===5 && styles.chipActive]} onPress={()=> toggleCustomDayGroup('weekdays')}><Text style={styles.chipText}>Weekdays</Text></TouchableOpacity>
            <TouchableOpacity style={[styles.chip, [6,7].every(d=> customDays.includes(d)) && styles.chipActive]} onPress={()=> toggleCustomDayGroup('weekend')}><Text style={styles.chipText}>Weekend</Text></TouchableOpacity>
            {[1,2,3,4,5,6,7].map(d=> (
              <TouchableOpacity key={d} style={[styles.chip, customDays.includes(d) && styles.chipActive]} onPress={()=> toggleCustomDay(d)}><Text style={styles.chipText}>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][d-1]}</Text></TouchableOpacity>
            ))}
          </View>
          <Text style={styles.label}>Exclusions (comma dates)</Text>
          <TextInput style={styles.input} placeholder='YYYY-MM-DD,YYYY-MM-DD' value={customExclusions} onChangeText={setCustomExclusions} />
          <Text style={styles.label}>Hours</Text>
          <View style={styles.rowWrap}>
            {HOURS.map(h=> (
              <TouchableOpacity key={h} disabled={isHourLocked(h)} style={[styles.hourBox, customHours.includes(h) && styles.hourPendingBox, isHourLocked(h) && {opacity:0.35, backgroundColor:'#bbb'}]} onPress={()=> toggleCustomHour(h)}>
                <Text style={[styles.hourText, isHourLocked(h)&& {textDecorationLine:'line-through'}]}>{hourLabel12(h)}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.rowWrap}>
            <TouchableOpacity style={styles.modeBtnSmall} onPress={()=> applyHourPreset('all')}><Text style={styles.modeBtnSmallText}>Select All</Text></TouchableOpacity>
            <TouchableOpacity style={styles.modeBtnSmall} onPress={()=> applyHourPreset('peak')}><Text style={styles.modeBtnSmallText}>Peak 6-10 PM</Text></TouchableOpacity>
            <TouchableOpacity style={styles.modeBtnSmall} onPress={()=> applyHourPreset('morning')}><Text style={styles.modeBtnSmallText}>Morning 6-10 AM</Text></TouchableOpacity>
            <TouchableOpacity style={styles.modeBtnSmall} onPress={()=> applyHourPreset('offpeak')}><Text style={styles.modeBtnSmallText}>Off-peak</Text></TouchableOpacity>
            <TouchableOpacity style={styles.modeBtnSmall} onPress={()=> setCustomHours([])}><Text style={styles.modeBtnSmallText}>Clear</Text></TouchableOpacity>
            <TouchableOpacity style={[styles.modeBtnSmall, retainLastPrice && styles.modeBtnSmallActive]} onPress={()=> setRetainLastPrice(r=> !r)}><Text style={styles.modeBtnSmallText}>Keep Price</Text></TouchableOpacity>
          </View>
          <Text style={styles.label}>Action</Text>
          <View style={styles.rowWrap}>
            <TouchableOpacity style={[styles.chip, customAction==='CLOSE' && styles.chipActive]} onPress={()=> setCustomAction(a=> a==='CLOSE'? undefined:'CLOSE')}><Text style={styles.chipText}>Close</Text></TouchableOpacity>
            <TouchableOpacity style={[styles.chip, customAction==='PRICE' && styles.chipActive]} onPress={()=> setCustomAction(a=> a==='PRICE'? undefined:'PRICE')}><Text style={styles.chipText}>Price</Text></TouchableOpacity>
          </View>
          {customAction==='PRICE' && (
            <TextInput style={styles.input} placeholder='₹ Price' value={customPrice} onChangeText={setCustomPrice} keyboardType='numeric' />
          )}
          {!!editingRuleId && (
            <View style={{marginTop:10, padding:10, backgroundColor:'#fff3e0', borderRadius:10, borderWidth:1, borderColor:'#ffe0b2'}}>
              <Text style={{fontSize:12, fontWeight:'700', color:'#e65100'}}>Editing {editingRuleId.startsWith('csr')? 'staged' : 'saved'} rule</Text>
              <Text style={{fontSize:10, marginTop:4, color:'#6d4c41'}}>Adjust any fields then press Update Rule, or Cancel.</Text>
              <View style={{flexDirection:'row', gap:8, marginTop:8}}>
                <TouchableOpacity onPress={cancelEdit} style={[styles.modeBtnSmall,{backgroundColor:'#b0bec5', borderColor:'#90a4ae'}]}><Text style={styles.modeBtnSmallText}>Cancel</Text></TouchableOpacity>
                <TouchableOpacity onPress={deleteEditingRule} style={[styles.modeBtnSmall,{backgroundColor:'#d32f2f', borderColor:'#d32f2f'}]}><Text style={[styles.modeBtnSmallText,{color:'#fff'}]}>Delete</Text></TouchableOpacity>
              </View>
            </View>
          )}
          <View style={{flexDirection:'row', marginTop:12, gap:10}}>
            <TouchableOpacity style={[styles.modeBtnSmall,{backgroundColor:'#455a64', borderColor:'#455a64', flex:1}]} onPress={stageCustomRule}>
              <Text style={[styles.modeBtnSmallText,{color:'#fff', textAlign:'center'}]}>{editingRuleId? 'Update Rule':'Stage Rule'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.modeBtnSmall, showCustomRules && styles.modeBtnSmallActive, {flex:1}]} onPress={()=> setShowCustomRules(s=> !s)}>
              <Text style={[styles.modeBtnSmallText,{textAlign:'center'}]}>{showCustomRules? 'Hide Rules':'Show Rules'}</Text>
            </TouchableOpacity>
          </View>
          {showCustomRules && (
            <>
              {customStaged.length>0 && (
                <View style={{marginTop:16}}>
                  <Text style={{fontWeight:'700', fontSize:13}}>Staged Rules ({customStaged.length})</Text>
                  {customStaged.map(r=> (
                    <View key={r.id} style={{marginTop:6, backgroundColor:'#fafafa', padding:10, borderRadius:10, borderWidth:2, borderColor: focusRuleId===r.id? '#ff9800':'#e0e0e0'}}>
                      <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'flex-start'}}>
                        <Text style={{flex:1, fontSize:12, fontWeight:'600'}}>{formatRulePreview(r)}</Text>
                        <View style={{flexDirection:'row', marginLeft:8, gap:6}}>
                          <TouchableOpacity onPress={()=> editStaged(r.id)}><Text style={{color:'#1976d2', fontSize:12, fontWeight:'700'}}>Edit</Text></TouchableOpacity>
                          <TouchableOpacity onPress={()=> removeStaged(r.id)}><Text style={{color:'#d32f2f', fontSize:12, fontWeight:'700'}}>✕</Text></TouchableOpacity>
                        </View>
                      </View>
                      {!!r.exclusions.length && (
                        <Text style={{marginTop:4, fontSize:10, color:'#b26a00'}}>Exclusions: {r.exclusions.join(', ')}</Text>
                      )}
                    </View>
                  ))}
                  <Text style={{marginTop:8, fontSize:11}}>This will affect {(()=> { if(!startDate||!endDate||customStaged.length===0) return 0; const dayMillis=86400000; const start=new Date(startDate); const end=new Date(endDate); const totalDays=Math.floor((end.getTime()-start.getTime())/dayMillis)+1; return totalDays * customStaged.reduce((a,r)=> Math.max(a,r.days.length),0); })()} day*groups.</Text>
                  {customConflicts.length>0 && (
                    <View style={{marginTop:8, backgroundColor:'#fff3cd', padding:8, borderRadius:8, borderWidth:1, borderColor:'#ffeeba'}}>
                      <Text style={{fontSize:11, fontWeight:'700', color:'#856404'}}>Conflicts: {customConflicts.length} existing rule(s) overlap</Text>
                      {customConflicts.slice(0,5).map((c:any,i:number)=> (<Text key={i} style={{fontSize:10, marginTop:2}}>- {c.withRule.action} {c.withRule.price? '₹'+c.withRule.price:''} {c.withRule.date_start?.slice(0,10)}→{c.withRule.date_end?.slice(0,10)}</Text>))}
                      {customConflicts.length>5 && <Text style={{fontSize:10, marginTop:2}}>…and {customConflicts.length-5} more</Text>}
                    </View>
                  )}
                </View>
              )}
              {existingRules.length>0 && (
                <View style={{marginTop:20}}>
                  <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
                    <Text style={{fontWeight:'700', fontSize:13}}>Existing Rules</Text>
                    {!selectMode && (
                      <TouchableOpacity onPress={()=> { setSelectMode(true); setSelectedExisting([]); }} style={[styles.modeBtnSmall,{paddingHorizontal:10}]}><Text style={styles.modeBtnSmallText}>Select</Text></TouchableOpacity>
                    )}
                    {selectMode && (
                      <View style={{flexDirection:'row', gap:8}}>
                        <TouchableOpacity onPress={()=> {
                          // toggle select all
                          if(selectedExisting.length===existingRules.length){ setSelectedExisting([]); } else { setSelectedExisting(existingRules.map(r=> r._id)); }
                        }} style={[styles.modeBtnSmall,{backgroundColor:'#0288d1', borderColor:'#0277bd'}]}><Text style={[styles.modeBtnSmallText,{color:'#fff'}]}>{selectedExisting.length===existingRules.length? 'Unselect All':'Select All'}</Text></TouchableOpacity>
                        <TouchableOpacity disabled={selectedExisting.length===0 || bulkDeleting} onPress={deleteSelectedExisting} style={[styles.modeBtnSmall, {backgroundColor:'#d32f2f', borderColor:'#d32f2f'}, (selectedExisting.length===0 || bulkDeleting) && {opacity:0.5}]}><Text style={[styles.modeBtnSmallText,{color:'#fff'}]}>{bulkDeleting? 'Deleting...' : `Delete (${selectedExisting.length})`}</Text></TouchableOpacity>
                        <TouchableOpacity onPress={()=> { setSelectMode(false); setSelectedExisting([]); }} style={[styles.modeBtnSmall,{backgroundColor:'#b0bec5', borderColor:'#90a4ae'}]}><Text style={styles.modeBtnSmallText}>Cancel</Text></TouchableOpacity>
                      </View>
                    )}
                  </View>
                  {existingRules.slice(0,10).map((er:any)=> {
                    const expanded = expandedRules.includes(er._id);
                    const selected = selectedExisting.includes(er._id);
                    return (
                      <View key={er._id} id={`rule-${er._id}`} style={{marginTop:6, backgroundColor: selected? '#ffe0b2':'#eef4fa', padding:8, borderRadius:8, borderWidth:2, borderColor: selected? '#fb8c00' : (focusRuleId===er._id? '#ff9800':'#d0e1f0')}}>
                        <TouchableOpacity onPress={()=> selectMode? toggleSelectExisting(er._id): toggleExpandRule(er._id)} style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
                          <Text style={{flex:1, fontSize:11, fontWeight:'600'}}>{er.action} {er.price? '₹'+er.price:''} {er.date_start?.slice(0,10)}→{er.date_end?.slice(0,10)}</Text>
                          {selectMode ? (
                            <Text style={{fontSize:11, fontWeight:'700', color:selected? '#e65100':'#1976d2'}}>{selected? '✓':'Pick'}</Text>
                          ): (
                            <Text style={{fontSize:11, color:'#1976d2'}}>{expanded? 'Hide':'Info'}</Text>
                          )}
                        </TouchableOpacity>
                        {expanded && (
                          <View style={{marginTop:6}}>
                            <Text style={{fontSize:11}}>{describeRule(er)}</Text>
                            {er.exclusions?.length? <Text style={{fontSize:10, marginTop:2, color:'#b26a00'}}>Exclusions: {er.exclusions.map((d:string)=> d.slice(0,10)).join(', ')}</Text>: null}
                            <View style={{flexDirection:'row', gap:10, marginTop:8}}>
                              {!selectMode && (
                                <>
                                  <TouchableOpacity onPress={()=> loadExistingRule(er)} style={[styles.modeBtnSmall,{backgroundColor:'#455a64', borderColor:'#455a64'}]}><Text style={[styles.modeBtnSmallText,{color:'#fff'}]}>Edit</Text></TouchableOpacity>
                                  <TouchableOpacity onPress={()=> deleteSingleRule(er._id)} style={[styles.modeBtnSmall,{backgroundColor:'#c62828', borderColor:'#b71c1c'}]}><Text style={[styles.modeBtnSmallText,{color:'#fff'}]}>Delete</Text></TouchableOpacity>
                                </>
                              )}
                            </View>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          )}
          {customStaged.length===0 && (
            <Text style={{marginTop:12, fontSize:11, color:'#555'}}>Stage at least one rule to enable Save.</Text>
          )}
          {!!customSuccess && <Text style={{marginTop:10, fontSize:11, color:'#2e7d32', fontWeight:'600'}}>{customSuccess}</Text>}
        </View>
      )}

  {showManage && mode==='week' && (
        <View style={[styles.section,{backgroundColor:'#fafafa'}]}>
          <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
            <Text style={styles.subTitle}>Manage (Select Day Range)</Text>
            <TouchableOpacity onPress={addWeekRange} style={[styles.chip,{backgroundColor:'#1976d2', borderColor:'#1976d2'}]}><Text style={{color:'#fff', fontWeight:'600'}}>+</Text></TouchableOpacity>
          </View>
          <Text style={{fontSize:12}}>Week window: {startDate} to {computedWeekEnd}</Text>
          {weekRanges.map(r=> {
            const closedCount = Object.values(r.hourStates).filter(h=> h.close).length;
            const pricedCount = Object.values(r.hourStates).filter(h=> h.prices && !h.close).length;
            const isActive = r.id===activeRangeId;
            return (
              <View key={r.id} style={[styles.rangeCard, isActive && styles.rangeCardActive]}>
                <TouchableOpacity activeOpacity={0.8} onPress={()=> setActiveRangeId(r.id)} style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
                  <Text style={{fontWeight:'700'}}>Range {r.startDate} → {r.endDate}</Text>
                  <View style={{flexDirection:'row', alignItems:'center', gap:8}}>
                    <Text style={styles.rangeMeta}>{closedCount} closed</Text>
                    <Text style={styles.rangeMeta}>{pricedCount} priced</Text>
                    {weekRanges.length>1 && (
                      <TouchableOpacity onPress={()=> removeWeekRange(r.id)} style={[styles.chip,{backgroundColor:'#d32f2f',borderColor:'#d32f2f'}]}><Text style={[styles.chipText,{color:'#fff'}]}>X</Text></TouchableOpacity>
                    )}
                  </View>
                </TouchableOpacity>
                {isActive && (
                  <View style={{marginTop:6}}>
                    <Text style={{fontSize:11}}>Start & End (no overlaps)</Text>
                    <Text style={[styles.patternHeader,{marginTop:4}]}>Start</Text>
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
                    <View style={{marginTop:18, padding:10, borderRadius:12, backgroundColor:'#fff', borderWidth:1, borderColor:'#ddd'}}>
                      <Text style={{fontWeight:'700'}}>Hour Management: {r.startDate} → {r.endDate}</Text>
                      {r.locked && <Text style={{fontSize:11, color:'#d32f2f', marginTop:4}}>Locked (saved). You can still add another range.</Text>}
                      <View style={{flexDirection:'row', marginTop:10, gap:10}}>
                        <TouchableOpacity disabled={r.locked} onPress={()=> setHourEditMode(m=> m==='closed'? undefined:'closed')} style={[styles.modeBtnSmall, hourEditMode==='closed' && styles.modeBtnSmallActive, r.locked && {opacity:0.5}]}><Text style={styles.modeBtnSmallText}>Closed</Text></TouchableOpacity>
                        <TouchableOpacity disabled={r.locked} onPress={()=> setHourEditMode(m=> m==='price'? undefined:'price')} style={[styles.modeBtnSmall, hourEditMode==='price' && styles.modeBtnSmallActive, r.locked && {opacity:0.5}]}><Text style={styles.modeBtnSmallText}>Price</Text></TouchableOpacity>
                        <TouchableOpacity disabled={r.locked} onPress={clearHourStates} style={[styles.modeBtnSmall,{backgroundColor:'#d32f2f', borderColor:'#d32f2f'}, r.locked && {opacity:0.4}]}><Text style={[styles.modeBtnSmallText,{color:'#fff'}]}>Clear</Text></TouchableOpacity>
                        <TouchableOpacity
                          disabled={r.locked || !hourEditMode}
                          onPress={()=> {
                            if(!hourEditMode || r.locked) return;
                            const selectable = HOURS.filter(h=> {
                              const st = r.hourStates[h];
                              if(hourEditMode==='closed') return !st?.close; // only add hours not already closed
                              // price mode: add hours that are not priced (or are closed) so user can re-price closed? keep closed out
                              return !(st?.prices && !st.close);
                            });
                            const allSelected = selectable.length>0 && selectable.every(h=> pendingHours.includes(h));
                            setPendingHours(allSelected? [] : selectable);
                          }}
                          style={[styles.modeBtnSmall, (!hourEditMode || r.locked) && {opacity:0.4}]}
                        >
                          {(() => {
                            if(!hourEditMode || r.locked) return <Text style={styles.modeBtnSmallText}>Select All</Text>;
                            const selectable = HOURS.filter(h=> {
                              const st = r.hourStates[h];
                              if(hourEditMode==='closed') return !st?.close;
                              return !(st?.prices && !st.close);
                            });
                            const allSelected = selectable.length>0 && selectable.every(h=> pendingHours.includes(h));
                            return <Text style={styles.modeBtnSmallText}>{allSelected? 'Deselect All' : 'Select All'}</Text>;
                          })()}
                        </TouchableOpacity>
                      </View>
                      {hourEditMode==='price' && !r.locked && (
                        <View style={{flexDirection:'row', gap:8, marginTop:10}}>
                          <View style={{flex:1}}>
                            <Text style={styles.smallLabel}>60m Price</Text>
                            <TextInput keyboardType='numeric' value={r.draftPrice60||''} onChangeText={v=> updateDraftPrice(r.id,'draftPrice60',v)} style={styles.input} />
                          </View>
                          <View style={{flex:1}}>
                            <Text style={styles.smallLabel}>120m Price</Text>
                            <TextInput keyboardType='numeric' value={r.draftPrice120||''} onChangeText={v=> updateDraftPrice(r.id,'draftPrice120',v)} style={styles.input} />
                          </View>
                        </View>
                      )}
                      {(() => {
                        const priceHours = Object.entries(r.hourStates).filter(([_,v])=> v.prices && !v.close);
                        if(priceHours.length===0) return null;
                        const groups: { [sig:string]: { hours:number[]; p60?:string; p120?:string } } = {};
                        priceHours.forEach(([h,v])=> {
                          const p60 = v.prices?.['60']||''; const p120 = v.prices?.['120']||'';
                          const sig = `60:${p60}|120:${p120}`;
                          if(!groups[sig]) groups[sig] = { hours:[], p60: p60||undefined, p120: p120||undefined };
                          groups[sig].hours.push(parseInt(h,10));
                        });
                        const sigKeys = Object.keys(groups);
                        return (
                          <View style={{marginTop:12}}>
                            <Text style={{fontSize:11, fontWeight:'700'}}>Price Summary</Text>
                            {sigKeys.map(k=> {
                                  const g = groups[k];
                                  const hrs = g.hours.sort((a:number,b:number)=>a-b).map(hourLabel12).join(', ');
                              return (
                                <Text key={k} style={{fontSize:11, marginTop:2}}>{sigKeys.length===1? 'All priced hours' : `Hours ${hrs}`}: {g.p60? `60m ₹${g.p60} `: ''}{g.p120? `120m ₹${g.p120}`: ''}</Text>
                              );
                            })}
                          </View>
                        );
                      })()}
          <Text style={{marginTop:12, fontSize:12}}>{r.locked? 'Locked: cannot edit after saving.' : 'Tap hours to select (staged). Press OK to confirm applying to ALL days in this range.'}</Text>
                      <View style={styles.rowWrap}>
                        {HOURS.map(h=> {
                          const st = r.hourStates[h];
                          const isClosed = st?.close;
                          const isPriced = !!st?.prices && !st?.close;
                          const isPending = pendingHours.includes(h);
                          return (
            <TouchableOpacity key={h} disabled={r.locked} onPress={()=> togglePendingHour(h)} style={[styles.hourBox, isClosed && styles.hourClosedBox, isPriced && styles.hourPricedBox, isPending && styles.hourPendingBox, r.locked && {opacity:0.5}]}>
                              <Text style={[styles.hourText, (isClosed||isPriced)&& {fontWeight:'700', color:'#fff'}]}>{hourLabel12(h)}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
          {pendingHours.length>0 && !r.locked && (
                        <View style={{flexDirection:'row', marginTop:8, gap:10}}>
                          <TouchableOpacity onPress={confirmCommitPending} style={[styles.modeBtnSmall, styles.okBtn]}><Text style={[styles.modeBtnSmallText,{color:'#fff'}]}>OK ✓</Text></TouchableOpacity>
                          <TouchableOpacity onPress={cancelPending} style={[styles.modeBtnSmall,{backgroundColor:'#b0bec5', borderColor:'#90a4ae'}]}><Text style={styles.modeBtnSmallText}>Cancel</Text></TouchableOpacity>
                        </View>
                      )}
                      <View style={{flexDirection:'row', flexWrap:'wrap', marginTop:8}}>
                        <View style={styles.legendItem}><View style={[styles.legendSwatch,{backgroundColor:'#d32f2f'}]} /><Text style={styles.legendText}>Closed</Text></View>
                        <View style={styles.legendItem}><View style={[styles.legendSwatch,{backgroundColor:'#2e7d32'}]} /><Text style={styles.legendText}>Priced</Text></View>
                        <View style={styles.legendItem}><View style={[styles.legendSwatch,{backgroundColor:'#1976d2'}]} /><Text style={styles.legendText}>Pending</Text></View>
                      </View>
                      {!!commitMessage && (
                        <View style={styles.commitMsgBox}>
                          <Text style={styles.commitMsg}>{commitMessage}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                )}
              </View>
            );
          })}
          <Text style={{fontSize:11,color:'#555',marginTop:6}}>Tap a range to edit. Overlaps blocked automatically.</Text>
          <Text style={{fontSize:11,color:'#555',marginTop:10}}>On submit we create rules per selected hour (closed or priced) for every day in the chosen range.</Text>
        </View>
      )}

      <TouchableOpacity disabled={submitting || (mode==='week' && weekRanges.length>0 && weekRanges.every(r=> r.locked)) || (mode==='custom' && customStaged.length===0)} style={[styles.submitBtn, (submitting || (mode==='week' && weekRanges.length>0 && weekRanges.every(r=> r.locked)) || (mode==='custom' && customStaged.length===0)) && {opacity:0.5}]} onPress={submit}>
        <Text style={styles.submitText}>{submitting? 'Submitting...' : (mode==='week'? (weekRanges.length>0 && weekRanges.every(r=> r.locked)? 'Saved':'Save') : (mode==='custom'? (customStaged.length? 'Save Rules':'Add a Rule First'):'Generate Slots'))}</Text>
      </TouchableOpacity>
      {mode==='week' && weekRanges.length>0 && weekRanges.every(r=> r.locked) && (
        <Text style={{marginTop:8, fontSize:12, color:'#d32f2f', fontWeight:'600'}}>All ranges locked. Add a new range to extend or edit in My Slots.</Text>
      )}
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
  hourPendingBox:{ backgroundColor:'#1976d2' },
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
  manageBtnText:{ color:'#fff', fontWeight:'600', fontSize:14 },
  rangeCard:{ marginTop:12, borderWidth:1, borderColor:'#cfd8dc', padding:10, borderRadius:12, backgroundColor:'#fff' },
  rangeCardActive:{ borderColor:'#1976d2', shadowColor:'#1976d2', shadowOpacity:0.15, shadowRadius:4 },
  rangeMeta:{ fontSize:11, color:'#555', marginLeft:6 },
  modeBtnSmall:{ backgroundColor:'#eceff1', borderWidth:1, borderColor:'#b0bec5', paddingHorizontal:12, paddingVertical:6, borderRadius:18 },
  modeBtnSmallActive:{ backgroundColor:'#1976d2', borderColor:'#1976d2' },
  modeBtnSmallText:{ fontSize:12, fontWeight:'600', color:'#000' },
  smallLabel:{ fontSize:11, fontWeight:'600', marginLeft:4, marginBottom:2 },
  hourClosedBox:{ backgroundColor:'#d32f2f' },
  hourPricedBox:{ backgroundColor:'#2e7d32' },
  legendItem:{ flexDirection:'row', alignItems:'center', marginRight:16, marginBottom:4 },
  legendSwatch:{ width:16, height:16, borderRadius:4, marginRight:6 },
  legendText:{ fontSize:11, fontWeight:'600', color:'#333' }
  ,okBtn:{ backgroundColor:'#2e7d32', borderColor:'#2e7d32' }
  ,commitMsgBox:{ marginTop:10, backgroundColor:'#e8f5e9', padding:8, borderRadius:8, borderWidth:1, borderColor:'#c8e6c9' },
  commitMsg:{ fontSize:11, color:'#2e7d32', fontWeight:'600' }
});

export default CreateSlotsScreen;
