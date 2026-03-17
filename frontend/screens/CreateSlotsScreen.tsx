import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput, Alert, Platform, ActivityIndicator, Switch } from 'react-native';
import TouchableOpacity from '../components/common/TouchableOpacity';
import { useToast } from '../components/common/ToastProvider';
import FieldCanvas from '../components/layout/FieldCanvas';
import SlotDetailModal from '../components/layout/SlotDetailModal';
import StadiumDashboard from '../components/layout/StadiumDashboard';
import LegendBar from '../components/layout/LegendBar';
import TodaySlotsPanel from '../components/slots/TodaySlotsPanel';
import WeekSlotsPanel from '../components/slots/WeekSlotsPanel';
import ModeSelector from '../components/slots/ModeSelector';
import DateInputs from '../components/slots/DateInputs';
import SubmitBar from '../components/slots/SubmitBar';
import WeekRangesManager from '../components/slots/WeekRangesManager';
import SportsManager from '../components/slots/SportsManager';
import StadiumToggles from '../components/slots/StadiumToggles';
import MultiDayTimeline from '../components/slots/MultiDayTimeline';
import UnitsFilterChips from '../components/slots/UnitsFilterChips';
import UnitsGrid from '../components/slots/UnitsGrid';
import CustomRulesPanel from '../components/slots/CustomRulesPanel';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';
import SlotsService from '../services/slots';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';
import { hourLabel12, isValidISODate, formatRulePreview, buildTodayRanges, buildRangesFromHours, buildRangesFromHalfHours, contiguousGroups, idxToLabel, maskFromDays, timeOverlap, convertUTCTimeToIST } from '../utils/slots';
import { scrollIntoViewWeb, scrollToTopWeb } from '../utils/scroll';
import useSlotGenerationForm from '../hooks/useSlotGenerationForm';

const DURATIONS = [30,60,120];
const HOURS = Array.from({length:24},(_,i)=>i);

// moved: hourLabel12, isValidISODate, formatRulePreview to utils/slots

const CreateSlotsScreen: React.FC = () => {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const mountedRef = useRef(true);
  const timeoutsRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // Clear any pending timeouts created in this screen
      timeoutsRef.current.forEach((t) => clearTimeout(t));
      timeoutsRef.current = [];
    };
  }, []);
  const [mode,setMode] = useState<'today'|'week'|'custom'>('today');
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
  // submitting managed by useSlotGenerationForm
  const [showManage,setShowManage] = useState(false);
  type HourState = { close?: boolean; prices?: { [k:string]: string }; sport?: string | null };
  type WeekRange = { id:string; startDate:string; endDate:string; hourStates: { [hour:number]: HourState }; draftPrice60?: string; draftPrice120?: string; locked?: boolean; lockedSports?: string[] };
  const [weekRanges,setWeekRanges] = useState<WeekRange[]>([]);
  const [activeRangeId,setActiveRangeId] = useState<string|undefined>();
  const [hourEditMode,setHourEditMode] = useState<undefined|'closed'|'price'>(undefined);
  // Removed global locked; we lock per range now
  const [commitMessage,setCommitMessage] = useState('');
  // Pending (staged) hour selections before confirmation
  const [pendingHours,setPendingHours] = useState<number[]>([]);
  // --- TODAY MODE STATE & HELPERS ---
  const todayISO = new Date().toISOString().slice(0,10);
  const todayDowIndex = (()=> { const d=new Date(); const js=d.getDay(); return (js+6)%7 +1; })(); // 1..7
  // Switch to half-hour segments (48 segments). idx 0 = 00:00-00:30, 1 = 00:30-01:00, ... 47 = 23:30-24:00
  const HALF_SEGMENTS = 48;
  type SportSlotData = { status:'open'|'closed'|'priced'; price?:number; pending?:boolean; pendingAction?:'CLOSE'|'PRICE'|'OPEN'; pendingPrice?:number };
  type TodaySlot = { idx:number; status:'open'|'closed'|'priced'; price?:number; pending?:boolean; pendingAction?:'CLOSE'|'PRICE'|'OPEN'; pendingPrice?:number; multiSportData?: Record<string, SportSlotData> };
  const [todaySlots,setTodaySlots] = useState<TodaySlot[]>(Array.from({length:HALF_SEGMENTS},(_,i)=> ({idx:i,status:'open'})));
  const [todaySelected,setTodaySelected] = useState<number[]>([]); // segment indices
  const [todayEditorMode,setTodayEditorMode] = useState<'PRICE'|'CLOSE'|'OPEN'>('PRICE');
  const [todayPriceInput,setTodayPriceInput] = useState('');
  // Split-mode price inputs for Today editor
  const [todayPriceHalfInput,setTodayPriceHalfInput] = useState('');
  const [todayPriceFullInput,setTodayPriceFullInput] = useState('');
  type StagedToday = { id:string; hours:number[]; action:'CLOSE'|'PRICE'|'OPEN'; price?:number; scopeLabel:string; originalRuleId?:string; isPseudoOpen?:boolean; overrideClosed?:boolean; category?:string };
  const [stagedToday,setStagedToday] = useState<StagedToday[]>([]);
  // Persisted / applied rules for today (visible even after Save)
  const [appliedToday,setAppliedToday] = useState<StagedToday[]>([]);
  const [editingTodayId,setEditingTodayId] = useState<string|undefined>();
  const [todayDeletingIds,setTodayDeletingIds] = useState<string[]>([]);
  const [showTodayEditor,setShowTodayEditor] = useState(false);
  const [todayBasePrice,setTodayBasePrice] = useState('');
  // Split-aware base prices for Stadium View info popup
  const [halfBasePrice,setHalfBasePrice] = useState('');
  const [fullBasePrice,setFullBasePrice] = useState('');
  // Split-mode staged price overrides per half-hour index (optimistic UI)
  const [splitPriceOverrides,setSplitPriceOverrides] = useState<Record<number,{half?:number; full?:number}>>({});
  // Category pricing loaded from Dashboard
  const [categoryPricing, setCategoryPricing] = useState<any>(null);
  // Global confirmation toggle for Today mode (per-day)
  const [confirmTodayChanges, setConfirmTodayChanges] = useState<boolean>(true);
  useEffect(()=> {
    (async()=> {
      try {
        const key = `suppressConfirmToday:${todayISO}`;
        const v = await AsyncStorage.getItem(key);
        setConfirmTodayChanges(!v); // if suppressed exists, disable confirmations
      } catch {/* ignore */}
    })();
  },[todayISO]);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  // Load category pricing from AsyncStorage
  useEffect(() => {
    (async () => {
      try {
        const savedPricing = await AsyncStorage.getItem('categoryPricing');
        if (savedPricing) {
          setCategoryPricing(JSON.parse(savedPricing));
        }
      } catch (error) {
        console.error('Error loading category pricing:', error);
      }
    })();
  }, [mode]); // Reload when mode changes

  // ===== Week mode editor state (reusing Today UI) =====
  const [weekSlots,setWeekSlots] = useState<TodaySlot[]>(Array.from({length:HALF_SEGMENTS},(_,i)=> ({idx:i,status:'open'})));
  const [weekSelected,setWeekSelected] = useState<number[]>([]);
  const [weekEditorMode,setWeekEditorMode] = useState<'PRICE'|'CLOSE'|'OPEN'>('PRICE');
  const [weekPriceInput,setWeekPriceInput] = useState('');
  const [weekPriceHalfInput,setWeekPriceHalfInput] = useState('');
  const [weekPriceFullInput,setWeekPriceFullInput] = useState('');
  const [weekBasePrice,setWeekBasePrice] = useState('');
  const [weekStaged,setWeekStaged] = useState<StagedToday[]>([]);
  const [weekEditingId,setWeekEditingId] = useState<string|undefined>();
  const [confirmWeekChanges,setConfirmWeekChanges] = useState<boolean>(true);
  const [weekDateRestored,setWeekDateRestored] = useState(false); // Track if date was auto-restored
  
  // Restore startDate from AsyncStorage when entering week mode
  useEffect(()=> {
    if(mode !== 'week') return;
    (async()=> {
      try {
        const savedDate = await AsyncStorage.getItem('weekModeStartDate');
        if(savedDate && !startDate) {
          // Only restore if current startDate is empty
          const d = new Date(savedDate);
          if(!isNaN(d.getTime())) {
            setStartDate(savedDate);
            setWeekDateRestored(true);
            console.log('📅 Restored week start date:', savedDate);
          }
        }
      } catch(e) { console.warn('Failed to restore week date:', e); }
    })();
  }, [mode]); // Only run when mode changes
  
  // Persist startDate to AsyncStorage when it changes in week mode
  useEffect(()=> {
    if(mode !== 'week' || !startDate) return;
    (async()=> {
      try {
        await AsyncStorage.setItem('weekModeStartDate', startDate);
        console.log('💾 Saved week start date:', startDate);
      } catch(e) { console.warn('Failed to save week date:', e); }
    })();
  }, [mode, startDate]);
  
  // Clear restored flag when user manually changes date
  const handleStartDateChange = (newDate: string) => {
    setWeekDateRestored(false);
    setStartDate(newDate);
  };
  
  // Clear saved date and reset (for "Use Different Week" action)
  const clearWeekDate = async () => {
    try {
      await AsyncStorage.removeItem('weekModeStartDate');
      setStartDate('');
      setWeekDateRestored(false);
      setWeekRanges([]);
      setWeekStaged([]);
      setActiveRangeId(undefined);
      console.log('🗑️ Cleared saved week date');
    } catch(e) { console.warn('Failed to clear week date:', e); }
  };
  
  useEffect(()=> { // per-week toggling of confirmation via AsyncStorage
    if(mode!== 'week') return;
    (async()=> { try { const key = `suppressConfirmWeek:${startDate||'__'}`; const v = await AsyncStorage.getItem(key); setConfirmWeekChanges(!v); } catch{} })();
  },[mode,startDate]);
  // Load existing rules for week mode to support carve logic on save
  useEffect(()=> {
    (async()=> {
      if(mode!=='week') return;
  try { const res = await SlotsService.listRules(); if(res.data?.rules) setExistingRules(res.data.rules); } catch{} }
    )();
  },[mode]);
  // Load existing rules for today mode
  useEffect(()=> {
    (async()=> {
      if(mode!=='today') return;
      try { const res = await SlotsService.listRules(); if(res.data?.rules) setExistingRules(res.data.rules); } catch{} }
    )();
  },[mode]);
  

  // ==== Advanced Layout & Bundle Support (units) ====
  const [layoutUnits,setLayoutUnits] = useState<any[]>([]); // fetched units
  const toast = useToast();
  const [layoutLoading,setLayoutLoading] = useState(false);
  const [selectedUnitIds,setSelectedUnitIds] = useState<string[]>([]);
  // Number of visible atomic units per sport (limits nets/courts shown). Default: only football turf.
  const [sportDisplayCounts, setSportDisplayCounts] = useState<Record<string, number>>({ football:1 });
  const [showAddSport, setShowAddSport] = useState(false);
  const optionalSportsAdded = useMemo(()=> Object.keys(sportDisplayCounts).filter(s=> s!=='football'), [sportDisplayCounts]);
  const sportKey = React.useCallback((sp?:string)=> {
    if(!sp) return '';
    if(sp==='cricket') return 'cricket_nets';
    if(sp==='cricket_nets') return 'cricket_nets';
    if(sp.startsWith('badminton')) return 'badminton';
    if(sp==='swimming_pool' || sp==='swimming') return 'swimming';
    return sp;
  },[]);
  // Prune selections whenever display counts change so hidden units/bundles are not kept selected
  useEffect(()=> {
    if(!layoutUnits.length) return;
    setSelectedUnitIds(prev => {
      const next = prev.filter(id => {
        const u = layoutUnits.find(x=> x._id===id);
        if(!u) return false;
        const sp = sportKey(u.metadata?.sport);
        if(sp && sp!=='football' && !sportDisplayCounts[sp]) return false; // sport removed
        if(u.kind==='UNIT' && sp && sp!=='football') {
          const limit = sportDisplayCounts[sp];
            if(!limit) return false;
          const m = /(\d+)/.exec(u.name||'');
          if(m){ const idx = parseInt(m[1],10); if(idx>limit) return false; }
        }
        return true;
      });
      // Also drop bundle if any of its children got removed (ensures clean state)
      return next.filter(id => {
        const u = layoutUnits.find(x=> x._id===id);
        if(!u || u.kind!=='BUNDLE') return true;
        const childIds = (u.childUnits||[]).map((c:any)=> c.toString());
  const anyMissing = childIds.some((cid:string) => !next.includes(cid));
        return !anyMissing; // remove bundle if any child missing
      });
    });
  }, [sportDisplayCounts, layoutUnits, sportKey]);
  const [includeBundles,setIncludeBundles] = useState(true);
  const [bundlePricingStrategy,setBundlePricingStrategy] = useState<'EXPLICIT'|'SUM'|'SUM_MULTIPLIER'>('EXPLICIT');
  const [sumMultiplier,setSumMultiplier] = useState('1');
  const [layoutEnabled,setLayoutEnabled] = useState(true);
  const [applyingTemplate,setApplyingTemplate] = useState(false);
  const [lastTemplate,setLastTemplate] = useState<string|undefined>();
  const [selectedCanvasUnit,setSelectedCanvasUnit] = useState<string|undefined>();
  const [slotsMap,setSlotsMap] = useState<Record<string, any[]>>({}); // unitId -> slots[] (today or range depending mode)
  const [slotLoading,setSlotLoading] = useState(false);
  const [utilizationPct,setUtilizationPct] = useState(0);
  const [revenueGoal,setRevenueGoal] = useState<number|undefined>();
  const [revenueActual,setRevenueActual] = useState<number|undefined>();
  // Removed Time Blocks toggle (always show blocks in canvas)
  const showTimeBlocks = true;
  const [showHeatmap,setShowHeatmap] = useState(false);
  // Removed Apply All Units toggle (replication disabled; user chooses unit explicitly)
  const applyAllUnits = false;
  const [slotDetail,setSlotDetail] = useState<{ unitId:string; hour:number; date:string }|null>(null);
  const [conflictUnits,setConflictUnits] = useState<Set<string>>(new Set());
  // Layout error state (if units fetch fails or layout disabled on server)
  const [layoutError,setLayoutError] = useState<string|undefined>();
  // Multi-sport filtering (advanced enhancement)
  const [selectedSports,setSelectedSports] = useState<string[]>([]); // empty => all
  // Multi-day timeline toggle
  const [showMultiTimeline,setShowMultiTimeline] = useState(false);
  // Calendar overlay for custom date selection
  const [showCalendar,setShowCalendar] = useState(false);
  const [calendarCursor,setCalendarCursor] = useState(()=> new Date());
  const [calendarSelectingEnd,setCalendarSelectingEnd] = useState(false);
  // Quick hour double-tap action mode (CLOSE or PRICE)
  const [quickActionMode,setQuickActionMode] = useState<'CLOSE'|'PRICE'>('CLOSE');
  const [quickPrice,setQuickPrice] = useState('');
  // Conflict explanation modal
  const [conflictExplain,setConflictExplain] = useState<{ unitId:string; title:string; lines:string[] }|null>(null);
  // Show all sports toggle
  const [showAllSports,setShowAllSports] = useState(false);
  // Track if initial load is complete
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  const reloadLayoutUnits = async () => {
    try {
      setLayoutLoading(true);
      setLayoutError(undefined);
      const res = await SlotsService.listUnits();
      if(Array.isArray(res.data?.units)){
        // Show all units - sportDisplayCounts will control visibility via UnitsGrid filtering
        setLayoutUnits(res.data.units);
        if(res.data.appliedTemplate){ setLastTemplate(res.data.appliedTemplate); }
        if(typeof res.data.revenueGoal === 'number') setRevenueGoal(res.data.revenueGoal);
        if(res.data.sportDisplayCounts && typeof res.data.sportDisplayCounts === 'object') {
          setSportDisplayCounts(res.data.sportDisplayCounts);
        }
        // Update selected unit IDs to include new units
        const atomic = res.data.units.filter((u:any)=> u.kind==='UNIT').map((u:any)=> u._id);
        setSelectedUnitIds(atomic);
      } else {
        setLayoutError('No units data returned');
      }
    } catch(e:any){
      const status = e?.response?.status;
      if(status===401){
        setLayoutError('Not authenticated or token expired. Please log out and login again as owner.');
      } else if(status===403){
        setLayoutError('Permission denied. Ensure you are logged in with an owner account.');
      } else {
        setLayoutError(e.response?.data?.error || e.message || 'Failed to load layout');
      }
    } finally { setLayoutLoading(false); }
  };

  useEffect(()=> { // fetch units once to know if layout enabled
    (async()=> {
      try {
        setLayoutLoading(true);
        setLayoutError(undefined);
  const res = await SlotsService.listUnits();
        if(Array.isArray(res.data?.units)){
          // Show all units - sportDisplayCounts will control visibility via UnitsGrid filtering
          setLayoutUnits(res.data.units);
          // Keep layoutEnabled always true - don't let API override it
          if(res.data.appliedTemplate){ setLastTemplate(res.data.appliedTemplate); }
          if(typeof res.data.revenueGoal === 'number') setRevenueGoal(res.data.revenueGoal);
          // Load sportDisplayCounts from backend
          if(res.data.sportDisplayCounts && typeof res.data.sportDisplayCounts === 'object') {
            setSportDisplayCounts(res.data.sportDisplayCounts);
          }
          // Always select atomic units since layout is always enabled
          const atomic = res.data.units.filter((u:any)=> u.kind==='UNIT').map((u:any)=> u._id);
          setSelectedUnitIds(atomic);
          setInitialLoadComplete(true);
          
          // Check and cleanup old Today mode rules
          if (mode === 'today') {
            try {
              const cleanupRes = await SlotsService.checkTodayCleanup();
              console.log('📅 Today cleanup check:', cleanupRes.data);
              if (cleanupRes.data?.archivedCount > 0) {
                toast?.show(`Archived ${cleanupRes.data.archivedCount} old rules`, { kind: 'info' });
              }
            } catch (cleanupErr) {
              console.warn('Today cleanup check failed:', cleanupErr);
            }
          }
        } else {
          setLayoutError('No units data returned');
        }
      } catch(e:any){
        const status = e?.response?.status;
        if(status===401){
          setLayoutError('Not authenticated or token expired. Please log out and login again as owner.');
        } else if(status===403){
          setLayoutError('Permission denied. Ensure you are logged in with an owner account.');
        } else {
          setLayoutError(e.response?.data?.error || e.message || 'Failed to load layout');
        }
      } finally { setLayoutLoading(false); }
    })();
  },[]);

  // Removed: Auto-sync sports from ManageSports to sportDisplayCounts
  // sportDisplayCounts should ONLY be updated when adding units via "Add Other Sports"
  // This ensures units only appear after explicitly adding them, not just from ManageSports

  // Save sportDisplayCounts to backend whenever it changes (after initial load)
  useEffect(() => {
    if (!initialLoadComplete) return; // Skip during initial load
    
    const saveSportCounts = async () => {
      try {
        await SlotsService.saveSportCounts(sportDisplayCounts);
      } catch (e) {
        console.error('Failed to save sport counts:', e);
      }
    };
    
    saveSportCounts();
  }, [sportDisplayCounts, initialLoadComplete]);

  // One-time migration: if old football template (HALF_A/HALF_B/FULL) present but no TURF_MAIN and user hasn't added 2nd turf yet, auto-merge to single
  const autoMergedRef = React.useRef(false);
  useEffect(()=> {
    if(autoMergedRef.current) return;
    const hasHalfA = layoutUnits.some(u=> u.code==='HALF_A' && u.active!==false);
    const hasHalfB = layoutUnits.some(u=> u.code==='HALF_B' && u.active!==false);
    const hasFull = layoutUnits.some(u=> u.code==='FULL' && u.active!==false);
    const hasSingle = layoutUnits.some(u=> u.code==='TURF_MAIN' && u.active!==false);
    if(hasHalfA && hasHalfB && hasFull && !hasSingle){
      (async()=> {
        try {
          const token = await AsyncStorage.getItem('authToken'); if(!token) return;
          await SlotsService.layoutFootball('merge');
          const unitsRes = await SlotsService.listUnits();
          if(Array.isArray(unitsRes.data?.units)){
            setLayoutUnits(unitsRes.data.units);
            const atomic = unitsRes.data.units.filter((u:any)=> u.kind==='UNIT').map((u:any)=> u._id);
            setSelectedUnitIds(atomic);
          }
          autoMergedRef.current = true;
        } catch(e){ /* ignore */ }
      })();
    }
  },[layoutUnits]);

  // Fetch slots for visualization when mode/date/unit selection changes (simplified: only today or current week start)
  useEffect(()=> {
    (async()=> {
      if(!layoutEnabled || selectedUnitIds.length===0) return;
      try {
        setSlotLoading(true);
  // Shared api client attaches auth token
        // Determine from/to
        let from: string|undefined; let to: string|undefined;
        if(mode==='today'){
          const d = new Date(); from = d.toISOString().slice(0,10); to=from; }
        if(mode==='week' && isValidISODate(startDate)){
          from = startDate; const end = new Date(startDate); end.setDate(end.getDate()+6); to = end.toISOString().slice(0,10); }
        // For custom we use startDate..endDate if both
        if(mode==='custom' && startDate && endDate){ from=startDate; to=endDate; }
        const qParams: any = {};
        if(from) qParams.from = from; if(to) qParams.to = to;
        const qp = Object.entries(qParams).map(([k,v])=> `${k}=${v}`).join('&');
  const res = await SlotsService.listSlots(qParams);
        if(Array.isArray(res.data?.slots)){
          const byUnit: Record<string, any[]> = {};
            res.data.slots.forEach((s:any)=> { const u = s.unit || 'legacy'; if(!byUnit[u]) byUnit[u]=[]; byUnit[u].push(s); });
          setSlotsMap(byUnit);
          // Utilization & revenue approximations
          let totalPlayable=0, booked=0, revenue=0;
          Object.values(byUnit).forEach(list=> {
            list.forEach(s=> {
              totalPlayable++;
              if(s.status==='booked') { booked++; revenue += s.price||0; }
              if(s.status==='reserved') { totalPlayable++; } // reserved counts as occupied slot window
            });
          });
          setUtilizationPct(totalPlayable? Math.round((booked/totalPlayable)*100):0);
          setRevenueActual(revenue);
        }
      } catch(e){ /* ignore */ } finally { setSlotLoading(false); }
    })();
  },[layoutEnabled, selectedUnitIds.join(','), mode, startDate, endDate]);

  const canvasUnits = useMemo(()=> {
    if(!layoutEnabled) return [] as any[];
    const normalizedSel = selectedSports.length ? selectedSports : [];
    const rawAll = normalizedSel.length
      ? layoutUnits.filter((u:any)=> normalizedSel.includes(sportKey(u.metadata?.sport)||''))
      : layoutUnits;
    const allPre = rawAll.filter((u:any)=> u.active !== false);
    const all = allPre.filter((u:any)=> {
      const sp = sportKey(u.metadata?.sport);
      if(sp && sp!=='football' && !sportDisplayCounts[sp]) return false; // hide sports not added
      const limit = sportDisplayCounts[sp];
      if(!limit) return sp==='football'? true : false; // if sport added it will have a limit
      if(u.kind==='BUNDLE') return true;
      const m = /(\d+)/.exec(u.name||'');
      if(!m) return true;
      const idx = parseInt(m[1],10);
      return idx <= limit;
    });
    // If single football turf active (TURF_MAIN active) keep only that for canvas to avoid showing halves/full prematurely
    const singleFootballActive = all.some((u:any)=> u.code==='TURF_MAIN' && u.active !== false);
    let sourceUnits = all;
    if(singleFootballActive){
      const main = all.filter((u:any)=> u.code==='TURF_MAIN');
      if(main.length){ sourceUnits = main; }
    }
    // Order: football units first, then cricket, then badminton for consistency
    const orderPriority = (u:any) => {
      const sk = sportKey(u.metadata?.sport);
      if(sk==='football') return 0;
      if(sk==='cricket_nets') return 1;
      if(sk==='badminton') return 2;
      return 5;
    };
    sourceUnits.sort((a:any,b:any)=> orderPriority(a)-orderPriority(b) || (a.name||'').localeCompare(b.name||'',undefined,{numeric:true}));
    const count = sourceUnits.length || 1;
    return sourceUnits.map((u:any, idx:number)=> {
      const pos = u.metadata?.position;
      const base = { x:0.05, y: (idx*(0.9/count))+0.05, w:0.4, h:0.8/count };
      const isSelected = selectedCanvasUnit === u._id || selectedUnitIds.includes(u._id);
      return {
        id: u._id,
        name: u.name,
        kind: u.kind,
        x: typeof pos?.x === 'number'? pos.x: base.x,
        y: typeof pos?.y === 'number'? pos.y: base.y,
        w: typeof pos?.w === 'number'? pos.w: base.w,
        h: typeof pos?.h === 'number'? pos.h: base.h,
        selected: isSelected,
        color: u.kind==='BUNDLE'? '#6c5ce7':'#0984e3'
      };
    });
  },[layoutUnits, selectedCanvasUnit, selectedUnitIds.join(','), layoutEnabled, selectedSports, sportDisplayCounts]);

  // Multi-sport grid mode whenever >1 active sport (either all or filtered selection)
  // Normalize & filter sports: only football + added optional sports count
  const distinctSports = useMemo(()=> {
    const norm = new Set<string>();
    // Add sports from existing layout units (prefer sportId.name over metadata.sport)
    layoutUnits.forEach(u=> {
      const sportName = (u.sportId?.name || u.metadata?.sport || 'football').toLowerCase();
      const sk = sportKey(sportName);
      if(!sk) return;
      norm.add(sk); // Add all sports that have units
    });
    // Add sports from sportDisplayCounts (even if no units exist in DB yet)
    Object.keys(sportDisplayCounts).forEach(sk => {
      if (sportDisplayCounts[sk] > 0) {
        norm.add(sk);
      }
    });
    return Array.from(norm);
  },[layoutUnits, sportDisplayCounts, sportKey]);
  const activeSports = useMemo(()=> {
    if(selectedSports.length){
      // selectedSports already stores normalized keys
      return selectedSports.filter(sk=> sk==='football' || sportDisplayCounts[sk]);
    }
    return distinctSports;
  },[selectedSports, distinctSports, sportDisplayCounts]);
  const hasOptionalSports = Object.keys(sportDisplayCounts).some(k => sportDisplayCounts[k] > 0);
  const multiSportGridMode = layoutEnabled && (activeSports.length > 1 || (hasOptionalSports && activeSports.length >= 1));
  const sportCanvasMap = useMemo(()=> {
    if(!multiSportGridMode) return {} as Record<string, any[]>;
    const map: Record<string, any[]> = {};
    activeSports.forEach(sp=> {
      if(sp!=='football' && !sportDisplayCounts[sp as string]) return; // skip un-added
      // Check both sportId.name (new) and metadata.sport (legacy)
      const sportUnitsAll = layoutUnits.filter(u=> {
        const unitSport = sportKey(u.sportId?.name || u.metadata?.sport);
        return unitSport === sp && u.active !== false;
      });
      const limit = sportDisplayCounts[sp as string];
      const sportUnits = sportUnitsAll.filter(u=> {
        if(!limit) return false; // un-added already skipped
        if(u.kind==='BUNDLE') return true;
        const m = /(\d+)/.exec(u.name||'');
        if(!m) return true;
        const idx = parseInt(m[1],10);
        return idx <= limit;
      });
      
      // If no units exist in database but sport is added via sportDisplayCounts, create virtual units
      let unitsToDisplay = sportUnits;
      if (sp !== 'football' && sportDisplayCounts[sp as string] && sportUnits.length === 0) {
        const count = sportDisplayCounts[sp as string] || 0;
        const sportLabel = sp === 'cricket_nets' ? 'Net' : sp === 'badminton' ? 'Court' : sp === 'swimming' ? 'Pool' : 'Unit';
        const bundleLabel = sp === 'cricket_nets' ? 'All Nets' : sp === 'badminton' ? 'All Courts' : sp === 'swimming' ? 'All Pools' : 'All Units';
        
        // Create individual units
        const individualUnits = Array.from({ length: count }, (_, idx) => ({
          _id: `virtual-${sp}-${idx + 1}`,
          name: `${sportLabel} ${idx + 1}`,
          kind: 'UNIT',
          active: true,
          metadata: { sport: sp }
        }));
        
        // Create bundle unit (required for FieldCanvas special rendering modes)
        const bundleUnit = {
          _id: `virtual-${sp}-bundle`,
          name: bundleLabel,
          kind: 'BUNDLE',
          active: true,
          metadata: { sport: sp }
        };
        
        unitsToDisplay = [...individualUnits, bundleUnit];
      }
      
      const count = unitsToDisplay.length || 1;
      map[sp as string] = unitsToDisplay.map((u:any, idx:number)=> {
        const base = { x:0.05, y: (idx*(0.9/count))+0.05, w:0.4, h:0.8/count };
        const pos = u.metadata?.position;
        const isSelected = selectedCanvasUnit === u._id || selectedUnitIds.includes(u._id);
        return {
          id: u._id,
          name: u.name,
          kind: u.kind,
          x: typeof pos?.x === 'number'? pos.x: base.x,
          y: typeof pos?.y === 'number'? pos.y: base.y,
          w: typeof pos?.w === 'number'? pos.w: base.w,
          h: typeof pos?.h === 'number'? pos.h: base.h,
          selected: isSelected,
          color: u.kind==='BUNDLE'? '#6c5ce7':'#0984e3'
        };
      });
    });
    return map;
  },[multiSportGridMode, layoutUnits, selectedCanvasUnit, selectedUnitIds.join(','), activeSports, sportDisplayCounts, sportKey]);

  // Unified card dimensions for multi-sport row (keeps visual rhythm)
  const SPORT_CANVAS_W = 320;
  const SPORT_CANVAS_H = 180;

  const unitSlotStatus = (unitId:string) => {
    const slots = slotsMap[unitId]||[];
    const anyBooked = slots.some(s=> s.status==='booked');
    const anyClosed = slots.some(s=> s.status==='closed');
    if(anyBooked) return 'booked'; if(anyClosed) return 'closed'; return 'available';
  };

  // ===== Multi-Day Timeline (week/custom) =====
  const dateList = useMemo(()=> {
    // Build chronological date array based on mode and selected range
    let from:string|undefined; let to:string|undefined;
    if(mode==='week' && isValidISODate(startDate)){
      from = startDate; const end = new Date(startDate); end.setDate(end.getDate()+6); to = end.toISOString().slice(0,10);
    } else if(mode==='custom' && startDate && endDate){
      from = startDate; to = endDate;
    }
    if(!from || !to) return [] as string[];
    const arr:string[]=[]; const s=new Date(from); const e=new Date(to);
    for(let d=new Date(s); d<=e; d.setDate(d.getDate()+1)) arr.push(d.toISOString().slice(0,10));
    return arr;
  },[mode,startDate,endDate]);

  const perUnitPerDate = useMemo(()=> {
    if(!dateList.length) return {} as Record<string, Record<string,{ total:number; booked:number; reserved:number; closed:number }>>;
    const out: Record<string, Record<string,{ total:number; booked:number; reserved:number; closed:number }>> = {};
    Object.entries(slotsMap).forEach(([unitId, list])=> {
      list.forEach((s:any)=> {
        const d = new Date(s.startTime).toISOString().slice(0,10);
        if(!dateList.includes(d)) return; // outside current window
        if(!out[unitId]) out[unitId] = {};
        if(!out[unitId][d]) out[unitId][d] = { total:0, booked:0, reserved:0, closed:0 };
        const cell = out[unitId][d];
        cell.total++;
        if(s.status==='booked') cell.booked++; else if(s.status==='reserved') cell.reserved++; else if(s.status==='closed') cell.closed++;
      });
    });
    return out;
  },[slotsMap,dateList]);

  const occupancyColor = (ratio:number) => {
    // 0 => green, 1 => red gradient
    const clamp = Math.max(0,Math.min(1,ratio));
    const r = Math.round(46 + (231-46)*clamp); // 0x2e -> 0xe7
    const g = Math.round(204 + (76-204)*clamp); // 0xcc -> 0x4c
    const b = Math.round(113 + (60-113)*clamp); // 0x71 -> 0x3c
    return `rgb(${r},${g},${b})`;
  };

  // Removed quickActions (Close All, Set Prices, Evening Slots, Tournament) per UX request.

  const toggleSelectUnit=(id:string)=> {
    const unit = layoutUnits.find(u=> u._id===id);
    if(!unit) return;

    // --- BUNDLE CLICK (e.g., All Nets) ---
    if(unit.kind==='BUNDLE') {
      // Only visible children participate in bundle logic (respect sportDisplayCounts)
      const childIdsRaw = (unit.childUnits||[]).map((c:any)=> c.toString());
      const childIds = childIdsRaw.filter((cid:string)=> {
        const cu = layoutUnits.find(u=> u._id===cid);
        if(!cu) return false;
        const sp = cu.metadata?.sport;
        if(!sp) return true;
        const limit = sportDisplayCounts[sp];
        if(!limit) return true;
        const m = /(\d+)/.exec(cu.name||'');
        if(!m) return true; const idx = parseInt(m[1],10); return idx <= limit;
      });
      const bundleSelected = selectedUnitIds.includes(id);
      const allChildrenSelected = childIds.every((cid:any)=> selectedUnitIds.includes(cid));
      if(bundleSelected || allChildrenSelected){
        // Clear bundle + all its children (deselect everything in that group)
        setSelectedUnitIds(prev=> prev.filter(x=> x!==id && !childIds.includes(x)));
      } else {
        // Full select: bundle + all children
        setSelectedUnitIds(prev=> {
          const filtered = prev.filter(x=> x!==id && !childIds.includes(x));
          return Array.from(new Set([...filtered, id, ...childIds]));
        });
      }
      return;
    }

    // --- CHILD (atomic unit) CLICK ---
    // Multi-select behaviour with auto bundle detection.
    const parentBundles = layoutUnits.filter(b=> b.kind==='BUNDLE' && (b.childUnits||[]).map((c:any)=> c.toString()).includes(id));
    setSelectedUnitIds(prev=> {
      let next = [...prev];
      const already = next.includes(id);

      // If any parent bundle currently selected, remove those bundles first (dropping outer highlight) but keep their children for toggling logic.
      parentBundles.forEach(b=> { if(next.includes(b._id)) next = next.filter(x=> x!==b._id); });

      if(already) {
        // Toggle off this child
        next = next.filter(x=> x!==id);
      } else {
        // Add this child
        next.push(id);
      }

      // For each parent bundle: if all children now selected, add bundle id; if not all, ensure bundle id absent.
      parentBundles.forEach(b=> {
        const childIds = (b.childUnits||[]).map((c:any)=> c.toString()).filter((cid:string)=> {
          const cu = layoutUnits.find(u=> u._id===cid);
          if(!cu) return false;
          const sp = cu.metadata?.sport;
          if(!sp) return true;
          const limit = sportDisplayCounts[sp];
          if(!limit) return true;
          const m = /(\d+)/.exec(cu.name||'');
          if(!m) return true; const idx = parseInt(m[1],10); return idx <= limit;
        });
        const allSelected = childIds.length>0 && childIds.every((cid:any)=> next.includes(cid));
        if(allSelected) {
          if(!next.includes(b._id)) next.push(b._id);
        } else {
          next = next.filter(x=> x!==b._id); // ensure not present
        }
      });

      return Array.from(new Set(next));
    });
  };
  const selectAllKind=(kind:'UNIT'|'BUNDLE')=> {
    const ids = layoutUnits.filter(u=> u.kind===kind).map(u=> u._id);
    const allSelected = ids.every(id=> selectedUnitIds.includes(id));
    if(allSelected){ setSelectedUnitIds(prev=> prev.filter(id=> !ids.includes(id))); }
    else { setSelectedUnitIds(prev=> Array.from(new Set([...prev, ...ids]))); }
  };
  const explainConflictForUnit = (unitId:string) => {
    if(!conflictUnits.has(unitId)) return;
    const unit = layoutUnits.find(u=> u._id===unitId);
    if(!unit) return;
    const lines:string[]=[];
    if(unit.kind==='BUNDLE'){
      // find child statuses
      const childIds = (unit.childUnits||[]).map((c:any)=> c.toString());
  childIds.forEach((cid:string)=> {
        const statusSet = new Set((slotsMap[cid]||[]).map(s=> s.status));
        if(statusSet.has('booked')||statusSet.has('reserved')) lines.push(`Child ${layoutUnits.find(u=> u._id===cid)?.name||cid} booked/reserved`);
        if(statusSet.has('closed')) lines.push(`Child ${layoutUnits.find(u=> u._id===cid)?.name||cid} closed`);
      });
      if(!lines.length) lines.push('Status mismatch between bundle and children');
    } else {
      // atomic: show parent bundles that are booked/reserved causing conflict
      const parentBundles = layoutUnits.filter(u=> u.kind==='BUNDLE' && (u.childUnits||[]).some((c:any)=> c.toString()===unitId));
      parentBundles.forEach(pb=> {
        const bStatuses = new Set((slotsMap[pb._id]||[]).map(s=> s.status));
        if(bStatuses.has('booked')||bStatuses.has('reserved')) lines.push(`Parent bundle ${pb.name} booked/reserved`);
        if(bStatuses.has('closed')) lines.push(`Parent bundle ${pb.name} closed`);
      });
      if(!lines.length) lines.push('Bundle-child availability mismatch');
    }
    setConflictExplain({ unitId, title: unit.name||'Unit', lines });
  };
  const allAtomicSelected = layoutUnits.filter(u=> u.kind==='UNIT').every(u=> selectedUnitIds.includes(u._id));
  const allBundleSelected = layoutUnits.filter(u=> u.kind==='BUNDLE').every(u=> selectedUnitIds.includes(u._id));
  // Dynamic football split state (halves + full bundle active)
  const footballSplitActive = useMemo(()=> {
    const halfA = layoutUnits.find(u=> u.code==='HALF_A' && u.active !== false);
    const halfB = layoutUnits.find(u=> u.code==='HALF_B' && u.active !== false);
    const full = layoutUnits.find(u=> u.code==='FULL' && u.active !== false && u.kind==='BUNDLE');
    return !!(halfA && halfB && full);
  },[layoutUnits]);
  const toggleFootballSplit = async ()=> {
    try {
      const token = await AsyncStorage.getItem('authToken'); if(!token) return;
      const endpoint = footballSplitActive? 'merge' : 'split';
  await SlotsService.layoutFootball(endpoint as 'split'|'merge');
  const unitsRes = await SlotsService.listUnits();
      if(Array.isArray(unitsRes.data?.units)){
        setLayoutUnits(unitsRes.data.units);
        // When splitting, auto-select halves; when merging, remove inactive ones
        if(!footballSplitActive){
          const halves = unitsRes.data.units.filter((u:any)=> ['HALF_A','HALF_B'].includes(u.code)).map((u:any)=> u._id);
          setSelectedUnitIds(prev=> Array.from(new Set([...prev, ...halves])));
        } else {
          setSelectedUnitIds(prev=> prev.filter(id=> unitsRes.data.units.some((u:any)=> u._id===id && u.active!==false)));
        }
      }
      toast.show(footballSplitActive? 'Halves merged (deactivated)' : 'Halves + Full bundle created', { kind:'success' });
    } catch(e:any){ Alert.alert('Football Split', e.response?.data?.error || e.message); }
  };
  const rebuildTodaySlots=()=> {
    // Compute sport-filtered unit IDs inline
    const isAllSportsMode = selectedSports.length === 0 || selectedSports.length > 1;
    let filteredUnitIds: string[] = [];
    if(layoutEnabled && selectedUnitIds.length && selectedSports.length === 1) {
      filteredUnitIds = selectedUnitIds.filter(unitId => {
        const unit = layoutUnits.find(u => u._id === unitId);
        if(!unit) return false;
        const unitSport = (unit.sportId?.name || unit.metadata?.sport || 'football').toLowerCase();
        const normalizedUnitSport = sportKey(unitSport);
        return selectedSports.includes(normalizedUnitSport);
      });
    }
    
    const affected = existingRules.filter(r=> {
      if(new Date(r.date_start) > new Date(todayISO) || new Date(r.date_end) < new Date(todayISO)) return false;
      const bit = 1 << (todayDowIndex-1);
      if((r.days_of_week & bit)===0) return false;
      if(r.exclusions?.some((ex:any)=> new Date(ex).toISOString().slice(0,10)===todayISO)) return false;
      
      // SPORT FILTERING LOGIC:
      if(layoutEnabled) {
        // Case 1: Sport-specific filter active
        if(filteredUnitIds.length > 0) {
          if(r.unit && !filteredUnitIds.includes(r.unit)) return false;
          if(!r.unit) return false;
        }
        // Case 2: "All Sports" - show all rules
      }
      
      return true;
    });
    
    // CRITICAL FIX: Sort rules by category priority before applying
    // This ensures base prices apply first, then specific categories override them
    // Matches the backend sorting logic in syncSlotsFromRules
    const categoryPriority: Record<string, number> = {
      'base': 1,       // Apply first (lowest priority)
      'offpeak': 2,    // Then offpeak
      'morning': 3,    // Then morning
      'afternoon': 4,  // Then afternoon
      'evening': 5     // Then evening (highest priority)
    };
    
    const sortedAffected = [...affected].sort((a, b) => {
      const aCat = a.metadata?.category || 'base';
      const bCat = b.metadata?.category || 'base';
      const aPriority = categoryPriority[aCat] || 99;
      const bPriority = categoryPriority[bCat] || 99;
      return aPriority - bPriority; // Lower priority = apply first
    });
    
    console.log('🎯 [CreateSlots] Applying rules in sorted order:');
    sortedAffected.forEach((r, idx) => {
      console.log(`  ${idx + 1}. Category: ${r.metadata?.category || 'base'}, Action: ${r.action}, Price: ${r.price || 0}, Time ranges: ${r.time_ranges?.length || 0}`);
    });
    
    const base:TodaySlot[] = Array.from({length:HALF_SEGMENTS},(_,i)=> ({idx:i,status:'open'}));
    
    // If All Sports mode, build multi-sport data
    if(isAllSportsMode && layoutEnabled) {
      // Initialize multiSportData for each slot
      base.forEach(slot => {
        slot.multiSportData = {};
      });
      
      // Group rules by sport
      affected.forEach(r=> {
        let sportName = 'turf';
        if(r.unit) {
          const unit = layoutUnits.find((u:any)=> u._id===r.unit);
          if(unit) {
            sportName = (unit.sportId?.name || unit.metadata?.sport || 'turf').toLowerCase();
          }
        }
        
        const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
        ranges.forEach((tr:any)=> {
          // CRITICAL TIMEZONE FIX: Rules store UTC times, must convert to IST for display
          // Example: UTC "00:30" → IST "06:00" → index 12 (displays as "6 AM")
          const istStart = convertUTCTimeToIST(tr.start);
          const istEnd = convertUTCTimeToIST(tr.end);
          
          const [sh,sm]=istStart.split(':').map(Number);
          const [eh,em]=istEnd.split(':').map(Number);
          const startIdx = sh*2 + (sm>=30?1:0);
          const endIdx = eh*2 + (em>0? (em>=30?1:0):0);
          
          // Handle midnight wrap-around (e.g., 11 PM - 2 AM)
          if(endIdx <= startIdx) {
            // Apply from startIdx to end of day
            for(let i=startIdx; i<HALF_SEGMENTS; i++){
              if(!base[i].multiSportData) base[i].multiSportData = {};
              if(!base[i].multiSportData![sportName]) {
                base[i].multiSportData![sportName] = { status: 'open' };
              }
              if(r.action==='CLOSE') {
                base[i].multiSportData![sportName].status='closed';
              } else if(r.action==='PRICE' && base[i].multiSportData![sportName].status!=='closed') {
                base[i].multiSportData![sportName].status='priced';
                base[i].multiSportData![sportName].price=r.price;
              }
            }
            // Apply from start of day to endIdx
            for(let i=0; i<=endIdx && i<HALF_SEGMENTS; i++){
              if(!base[i].multiSportData) base[i].multiSportData = {};
              if(!base[i].multiSportData![sportName]) {
                base[i].multiSportData![sportName] = { status: 'open' };
              }
              if(r.action==='CLOSE') {
                base[i].multiSportData![sportName].status='closed';
              } else if(r.action==='PRICE' && base[i].multiSportData![sportName].status!=='closed') {
                base[i].multiSportData![sportName].status='priced';
                base[i].multiSportData![sportName].price=r.price;
              }
            }
          } else {
            // Normal range (no wrap-around)
            for(let i=startIdx; i<=endIdx && i<HALF_SEGMENTS; i++){
              if(!base[i].multiSportData) base[i].multiSportData = {};
              if(!base[i].multiSportData![sportName]) {
                base[i].multiSportData![sportName] = { status: 'open' };
              }
              if(r.action==='CLOSE') {
                base[i].multiSportData![sportName].status='closed';
              } else if(r.action==='PRICE' && base[i].multiSportData![sportName].status!=='closed') {
                base[i].multiSportData![sportName].status='priced';
                base[i].multiSportData![sportName].price=r.price;
              }
            }
          }
        });
      });
    } else {
      // Single sport mode - use SORTED rules to respect category priority
      // CRITICAL FIX: Use sortedAffected (sorted by category) instead of affected
      // This ensures base prices apply first, then category-specific prices override
      sortedAffected.forEach(r=> {
        const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
        ranges.forEach((tr:any)=> {
          // CRITICAL TIMEZONE FIX: Rules store UTC times, must convert to IST for display
          // Example: UTC "00:30" → IST "06:00" → index 12 (displays as "6 AM")
          const istStart = convertUTCTimeToIST(tr.start);
          const istEnd = convertUTCTimeToIST(tr.end);
          
          const [sh,sm]=istStart.split(':').map(Number);
          const [eh,em]=istEnd.split(':').map(Number);
          const startIdx = sh*2 + (sm>=30?1:0);
          const endIdx = eh*2 + (em>0? (em>=30?1:0):0);
          
          // Handle midnight wrap-around (e.g., 11 PM - 2 AM)
          if(endIdx <= startIdx) {
            console.log(`    ⏰ Midnight wrap: ${istStart}-${istEnd} → slots ${startIdx}-47 + 0-${endIdx}`);
            // Apply from startIdx to end of day
            for(let i=startIdx; i<HALF_SEGMENTS; i++){
              if(r.action==='CLOSE') base[i].status='closed';
              else if(r.action==='PRICE' && base[i].status!=='closed'){ base[i].status='priced'; base[i].price=r.price; }
            }
            // Apply from start of day to endIdx
            for(let i=0; i<=endIdx && i<HALF_SEGMENTS; i++){
              if(r.action==='CLOSE') base[i].status='closed';
              else if(r.action==='PRICE' && base[i].status!=='closed'){ base[i].status='priced'; base[i].price=r.price; }
            }
          } else {
            // Normal range (no wrap-around)
            console.log(`    ⏰ Normal range: ${istStart}-${istEnd} → slots ${startIdx}-${endIdx} (${r.action} ${r.action === 'PRICE' ? '₹' + r.price : ''})`);
            for(let i=startIdx; i<=endIdx && i<HALF_SEGMENTS; i++){
              if(r.action==='CLOSE') base[i].status='closed';
              else if(r.action==='PRICE' && base[i].status!=='closed'){ base[i].status='priced'; base[i].price=r.price; }
            }
          }
        });
      });
    }
    
    // Apply staged changes (only in single sport mode, not All Sports)
    if(!isAllSportsMode) {
      // CRITICAL: Sort staged rules so base prices apply first, then category prices override them
      // This prevents base price from overwriting category-specific prices
      const sortedStaged = [...stagedToday].sort((a, b) => {
        // Base prices first (category: 'base')
        if (a.category === 'base' && b.category !== 'base') return -1;
        if (a.category !== 'base' && b.category === 'base') return 1;
        // Then CLOSE actions
        if (a.action === 'CLOSE' && b.action !== 'CLOSE') return -1;
        if (a.action !== 'CLOSE' && b.action === 'CLOSE') return 1;
        // Category prices last (offpeak, morning, afternoon, evening)
        return 0;
      });
      
      sortedStaged.forEach(st=> {
        st.hours.forEach(i=> {
          const slot=base[i]; if(!slot) return;
          slot.pending = true;
          slot.pendingAction = st.action;
          if(st.action==='CLOSE') {
            slot.status='closed';
            delete slot.price; delete slot.pendingPrice;
          } else if(st.action==='OPEN') {
            slot.status='open';
            delete slot.price; delete slot.pendingPrice;
          } else if(st.action==='PRICE') {
            if(slot.status==='closed' && !st.overrideClosed){
              slot.pendingAction='CLOSE';
              return;
            }
            slot.status='priced';
            slot.pendingPrice = st.price;
            slot.price = st.price;
          }
        });
      });
    }
    console.log('✅ [CreateSlots] Timeline rebuilt with', base.filter(s => s.status === 'closed').length, 'closed slots,', base.filter(s => s.status === 'priced').length, 'priced slots');
    console.log('📊 [CreateSlots] Sample slots:', [
      { idx: 0, ...base[0] },
      { idx: 2, ...base[2] },
      { idx: 12, ...base[12] },
      { idx: 25, ...base[25] },
      { idx: 36, ...base[36] }
    ]);
    
    setTodaySlots(base);
  };
  // Build persistent applied list from existing saved rules for today
  const rebuildAppliedToday=()=> {
    const bit = 1 << (todayDowIndex-1);
    const todayDate = new Date(todayISO);
    const toHalfIdx=(h:number,m:number)=> h*2 + (m>=30?1:0);
    const dedupMap: Record<string, StagedToday> = {};
    
    // Compute sport-filtered unit IDs inline (cannot use sportFilteredUnitIds as it's defined later)
    // When selectedSports is empty => "All Sports" mode => filteredUnitIds should be EMPTY (show only global rules)
    // When selectedSports has MULTIPLE values => treat as "All Sports" mode (show only global rules)
    // When selectedSports has ONE value => show only units matching that sport
    let filteredUnitIds: string[] = [];
    if(layoutEnabled && selectedUnitIds.length && selectedSports.length === 1) {
      filteredUnitIds = selectedUnitIds.filter(unitId => {
        const unit = layoutUnits.find(u => u._id === unitId);
        if(!unit) return false;
        const unitSport = (unit.sportId?.name || unit.metadata?.sport || 'football').toLowerCase();
        const normalizedUnitSport = sportKey(unitSport);
        // Check if this unit's sport is in the selected sports array
        return selectedSports.includes(normalizedUnitSport);
      });
    }
    
    console.log('🔄 rebuildAppliedToday:', {
      selectedSports,
      selectedUnitIds: selectedUnitIds.length,
      filteredUnitIds: filteredUnitIds.length,
      filteredUnitIdsList: filteredUnitIds,
      layoutEnabled,
      totalRules: existingRules.length,
      isAllSportsMode: selectedSports.length === 0
    });
    
    existingRules.forEach(r=> {
      if(new Date(r.date_start) > todayDate || new Date(r.date_end) < todayDate) return;
      if((r.days_of_week & bit)===0) return;
      if(r.exclusions?.some((ex:any)=> new Date(ex).toISOString().slice(0,10)===todayISO)) return;
      
      console.log('📋 Processing rule:', {
        ruleId: r._id,
        action: r.action,
        price: r.price,
        unit: r.unit,
        filteredUnitIds: filteredUnitIds,
        isAllSportsMode: filteredUnitIds.length === 0,
        layoutEnabled
      });
      
      // SPORT FILTERING LOGIC:
      if(layoutEnabled) {
        console.log('🎯 Sport filtering check:', {
          ruleId: r._id,
          hasUnit: !!r.unit,
          unitValue: r.unit,
          filteredCount: filteredUnitIds.length,
          isInFilteredList: r.unit ? filteredUnitIds.includes(r.unit) : 'N/A'
        });
        
        // Case 1: Sport-specific filter active (basketball, turf, etc.)
        if(filteredUnitIds.length > 0) {
          console.log('✅ Case 1: Sport-specific filter (filteredUnitIds.length > 0)');
          // If rule has a unit, it must be in our filtered units list
          if(r.unit && !filteredUnitIds.includes(r.unit)) {
            console.log('⏭️ Skipping rule (unit not in filtered list):', r._id, 'unit:', r.unit);
            return;
          }
          // If rule has NO unit (global rule), skip it when sport filter is active
          if(!r.unit) {
            console.log('⏭️ Skipping global rule (sport filter active):', r._id);
            return;
          }
        }
        // Case 2: "All Sports" selected - show ALL rules from all sports
        // Don't filter out any rules - show everything
      }
      
      console.log('✅ Including rule:', r._id, 'action:', r.action, 'unit:', r.unit);
      const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
      const hours:number[]=[];
      ranges.forEach((tr:any)=> {
        // CRITICAL TIMEZONE FIX: Rules store UTC times, must convert to IST for display
        const istStart = convertUTCTimeToIST(tr.start);
        const istEnd = convertUTCTimeToIST(tr.end);
        
        const [sh,sm]=istStart.split(':').map(Number);
        const [eh,em]=istEnd.split(':').map(Number);
        const s = toHalfIdx(sh,sm); const e = toHalfIdx(eh,em>0?em:0)+(em>0 && em<30?0:0);
        
        // Handle midnight wrap-around (e.g., IST "05:30-00:00" from UTC "00:00-18:30")
        if(e <= s) {
          // Add from start index to end of day
          for(let i=s; i<HALF_SEGMENTS; i++) hours.push(i);
          // Add from start of day to end index
          for(let i=0; i<=e && i<HALF_SEGMENTS; i++) hours.push(i);
        } else {
          // Normal range (no wrap)
          for(let i=s; i<=e && i<HALF_SEGMENTS; i++) hours.push(i);
        }
      });
      if(!hours.length) return;
      const key = `${r.action}|${r.price||''}|${hours.sort((a,b)=>a-b).join('_')}`;
      if(!dedupMap[key]){
        const uniqueHours = Array.from(new Set(hours)).sort((a,b)=>a-b);
        const contiguousGroups=(indices:number[])=> { const sorted=[...indices].sort((a,b)=>a-b); const groups:number[][]=[]; let cur:number[]=[]; sorted.forEach(n=> { if(!cur.length || n===cur[cur.length-1]+1) cur.push(n); else { groups.push(cur); cur=[n]; } }); if(cur.length) groups.push(cur); return groups; };
        const idxToLabel=(i:number)=> { const h=Math.floor(i/2); const m=i%2?30:0; const period=h<12?'AM':'PM'; const hr12=(h%12)||12; return `${hr12}${m?':'+m.toString().padStart(2,'0'):''} ${period}`; };
        
        // Special case: if all 48 slots (full day), show "All Day"
        let scopeLabel;
        if(uniqueHours.length === HALF_SEGMENTS) {
          scopeLabel = r.action==='CLOSE'? 'All Day Closed' : `All Day Price ₹${r.price}`;
        } else {
          const labelRanges = contiguousGroups(uniqueHours).map(g=> `${idxToLabel(g[0])}–${idxToLabel(g[g.length-1]+1)}`);
          scopeLabel = r.action==='CLOSE'? `${labelRanges.join(', ')} Closed` : `${labelRanges.join(', ')} Price ₹${r.price}`;
        }
        
        dedupMap[key] = { id:r._id, hours:uniqueHours, action: r.action==='CLOSE'?'CLOSE':'PRICE', price: r.action==='PRICE'? r.price: undefined, scopeLabel, originalRuleId:r._id };
      }
    });
    // Preserve existing pseudo OPEN entries (isPseudoOpen)
    const pseudoOpens = appliedToday.filter(a=> a.isPseudoOpen);
    setAppliedToday([...Object.values(dedupMap), ...pseudoOpens]);
  };
  
  // Week helpers mirroring Today behaviour
  const weekToggleHour=(i:number)=> { setWeekSelected(prev=> prev.includes(i)? prev.filter(x=> x!==i): [...prev,i].sort((a,b)=>a-b)); };
  const weekSelectBlock=(from:number,to:number)=> { const range= from<=to? Array.from({length:(to-from+1)},(_,i)=> from+i): Array.from({length:(from-to+1)},(_,i)=> to+i); setWeekSelected(range); };
  // Evening: 6 PM - 1 AM = indices 36-47 + 0-1 (non-contiguous)
  const weekSelectEveningFull=()=> { setWeekSelected([...Array.from({length:12},(_,i)=>36+i), 0, 1].sort((a,b)=>a-b)); };
  const weekClearSelection=()=> { setWeekSelected([]); setWeekEditingId(undefined); };
  const addStagedWeek= async (action:'CLOSE'|'PRICE'|'OPEN')=> {
    console.log('addStagedWeek called', { action, activeRangeId, activeRangeExists: !!activeRange, weekSelectedLen: weekSelected.length, selectedSports, selectedSportTypes, weekEditorMode });
    if(!activeRange) return;
    const currentSport = selectedSports.length === 1 ? selectedSports[0] : null;
    // Check if current sport is locked
    // Allow staging PRICE and CLOSE even when the sport was previously saved/locked
    // so users can override visual state before saving; only block explicit OPEN edits.
    if(activeRange.lockedSports && currentSport && activeRange.lockedSports.includes(currentSport) && action === 'OPEN') {
      Alert.alert('Sport Locked', `This week range has already been saved for ${currentSport}. Please select a different week or sport.`);
      return;
    }
    if(weekSelected.length===0) return;
    // Prevent adding staged changes in All Sports mode
    if(selectedSports.length === 0) {
      Alert.alert('All Sports Mode', 'Please select a specific sport to make changes. \"All Sports\" mode is for viewing only.');
      return;
    }
    // Prevent adding when multiple sports selected
    if(selectedSportTypes.length > 1) {
      Alert.alert('Multiple Sports', 'Please select units from a single sport only.');
      return;
    }
    const id = weekEditingId || ('wk-'+(weekStaged.length+1));
    const hours=[...weekSelected];
    const groups = contiguousGroups(hours);
    const priceVal = action==='PRICE'? parseFloat((footballSplitActive? (weekPriceHalfInput||weekPriceFullInput||weekPriceInput) : weekPriceInput) || '0') : undefined;
    console.log('addStagedWeek priceVal:', priceVal);
    // confirmation summary (similar to today)
    if(action && confirmWeekChanges){
      const changes: Record<string, number[]> = {};
      const keyFor=(from:'open'|'closed'|'priced', to:'OPEN'|'CLOSE'|'PRICE')=> `${from[0].toUpperCase()+from.slice(1)} → ${to==='OPEN'?'Open':(to==='CLOSE'?'Closed':(footballSplitActive && ((weekPriceHalfInput||'').trim() || (weekPriceFullInput||'').trim())? `Price (Half ${weekPriceHalfInput||'-'}/Full ${weekPriceFullInput||'-'})` : `Price ₹${priceVal||''}`))}`;
      hours.forEach(i=> {
        const s = weekSlots.find(t=> t.idx===i) || { status:'open' } as TodaySlot;
        const from = s.status;
        if(action==='OPEN' && from!=='open'){ const k=keyFor(from,'OPEN'); (changes[k]||(changes[k]=[])).push(i); }
        else if(action==='CLOSE' && from!=='closed'){ const k=keyFor(from,'CLOSE'); (changes[k]||(changes[k]=[])).push(i); }
        else if(action==='PRICE'){ const fromPrice = (s.status==='priced'? (s.pendingPrice ?? s.price): undefined); const isDiff=(from!=='priced') || (typeof priceVal==='number' && fromPrice!==undefined && priceVal!==fromPrice); if(isDiff){ const k=keyFor(from,'PRICE'); (changes[k]||(changes[k]=[])).push(i); } }
      });
      const keys = Object.keys(changes);
      if(keys.length){
        const lines = keys.map(k=> { const idxs = changes[k].sort((a,b)=>a-b); const g = contiguousGroups(idxs); const label = g.map(x=> `${idxToLabel(x[0])}–${idxToLabel(x[x.length-1]+1)}`).join(', '); return `${k} • ${label}`; }).join('\n');
        const choice = await (async(): Promise<'cancel'|'apply'|'apply_noask'> => {
          if(Platform.OS==='web'){
            try { const w:any=(globalThis as any).window; if(w?.confirm){ const ok = w.confirm(`Confirm Changes (Week)\n\n${lines}\n\nApply?`); if(!ok) return 'cancel'; const noask=w.confirm("Don't ask again for this week?\n\nOK = Don't ask, Cancel = Ask"); return noask? 'apply_noask':'apply'; } } catch{}
          }
          return await new Promise(resolve=> { Alert.alert('Confirm Week Changes', lines+'\n\nApply?', [ {text:'Cancel', style:'cancel', onPress:()=> resolve('cancel')}, {text:'Apply', onPress:()=> resolve('apply')}, {text:"Apply (Don't ask this week)", onPress:()=> resolve('apply_noask')} ]); });
        })();
        if(choice==='cancel') return;
        if(choice==='apply_noask'){
          try { await AsyncStorage.setItem(`suppressConfirmWeek:${startDate||'__'}`,'1'); } catch{}
          setConfirmWeekChanges(false);
        }
      }
    }
    // Prepare a scope label for the staged entry so UI shows staged chips
    const labelRanges = groups.map(g=> `${idxToLabel(g[0])}–${idxToLabel(g[g.length-1]+1)}`);
    const scopeLabel = action==='CLOSE'? `${labelRanges.join(', ')} Closed` : action==='PRICE'? `${labelRanges.join(', ')} Price ₹${priceVal}` : `Open ${labelRanges.join(', ')}`;

    // Compute and apply updated hourStates locally so UI updates immediately
    const stagedId = weekEditingId || ('wk-'+(weekStaged.length+1));
    const hourSet = new Set(hours);
    // Update weekStaged with overlap cleanup
    setWeekStaged(prev => {
      const updated: StagedToday[] = [];
      prev.forEach(entry => {
        if(action === 'CLOSE' && entry.action === 'PRICE'){
          const remaining = entry.hours.filter(h => !hourSet.has(h));
          if(remaining.length){
            const rg = contiguousGroups(remaining);
            const label = rg.map(g=> `${idxToLabel(g[0])}–${idxToLabel(g[g.length-1]+1)}`).join(', ');
            updated.push({ ...entry, hours: remaining, scopeLabel: `${label} Price ₹${entry.price ?? (entry.prices?.['60']||'')}` });
          }
        } else if(action === 'PRICE' && entry.action === 'CLOSE'){
          const remaining = entry.hours.filter(h => !hourSet.has(h));
          if(remaining.length){
            const rg = contiguousGroups(remaining);
            const label = rg.map(g=> `${idxToLabel(g[0])}–${idxToLabel(g[g.length-1]+1)}`).join(', ');
            updated.push({ ...entry, hours: remaining, scopeLabel: `${label} Closed` });
          }
        } else {
          updated.push(entry);
        }
      });
      updated.push({ id: stagedId, hours, action, price: priceVal, scopeLabel });
      return updated;
    });
    try { toast.show('Staged week changes', { kind:'success' }); } catch(e) { /* noop */ }

    // Prepare a local copy of hourStates for the active range (apply changes locally)
    // 🔧 FIX: Use activeRangeId instead of captured object to ensure we read from latest state
    const rangeIdToUpdate = activeRange?.id;
    if (!rangeIdToUpdate) return;

    // Persist changes using functional update to ensure we have latest hourStates
    setWeekRanges(prev => {
      const currentRange = prev.find(r => r.id === rangeIdToUpdate);
      if (!currentRange) return prev;
      
      // Build localHs from LATEST hourStates (from prev, not stale activeRange)
      const localHs: { [hour:number]: any } = { ...(currentRange.hourStates || {}) };
      hours.forEach(h => {
        if(action === 'CLOSE') {
          localHs[h] = { close: true, sport: currentSport };
        } else if(action === 'OPEN') {
          delete localHs[h];
        } else if(action === 'PRICE' && priceVal !== undefined && priceVal !== null && !Number.isNaN(priceVal)) {
          localHs[h] = { prices: { '60': String(priceVal) }, sport: currentSport };
        }
      });
      
      return prev.map(r => r.id === rangeIdToUpdate ? { ...r, hourStates: localHs } : r);
    });

    // Immediately update weekSlots using the hours being modified
    setWeekSlots(prev => {
      const next = prev.map(s => ({ ...s }));
      hours.forEach(h => {
        if(h < 0 || h >= next.length) return;
        const slot = next[h];
        if(!slot) return;
        slot.pending = true;
        if(action === 'CLOSE') {
          slot.status = 'closed';
          slot.pendingAction = 'CLOSE';
          delete slot.price;
          delete slot.pendingPrice;
        } else if(action === 'OPEN') {
          slot.status = 'open';
          slot.pendingAction = 'OPEN';
          delete slot.price;
          delete slot.pendingPrice;
        } else if(action === 'PRICE' && priceVal !== undefined) {
          slot.status = 'priced';
          slot.pendingAction = 'PRICE';
          slot.pendingPrice = priceVal;
          slot.price = priceVal;
        }
      });
      return next;
    });
    // reset editor inputs
    setWeekSelected([]); setWeekPriceInput(''); setWeekPriceHalfInput(''); setWeekPriceFullInput('');
  };
  // Handler for per-sport edits from All-Sports popup in Week mode
  const addStagedPerSport = async (sport: string, action: 'PRICE'|'CLOSE'|'OPEN', price?: number, idx?: number) => {
    if(!activeRange) return;
    try{
      // If price not provided, prompt on web; otherwise use provided value
      let priceVal = price;
      if(action === 'PRICE' && (priceVal === undefined || priceVal === null)){
        if(typeof window !== 'undefined' && (window as any).prompt){
          const p = (window as any).prompt(`Set price for ${sport} (₹)`, '');
          if(p === null) return; // cancelled
          const n = parseFloat(p);
          if(Number.isNaN(n)) { alert('Invalid price'); return; }
          priceVal = n;
        } else {
          // fallback: use 0
          priceVal = 0;
        }
      }

      const hours = typeof idx === 'number' ? [idx] : (weekSelected.length? [...weekSelected] : []);
      if(hours.length === 0) return;

      // Build staged entry scoped to sport
      const stagedId = 'wksp-'+Date.now();
      const groups = contiguousGroups(hours);
      const labelRanges = groups.map(g=> `${idxToLabel(g[0])}–${idxToLabel(g[g.length-1]+1)}`);
      const scopeLabel = action==='CLOSE'? `${labelRanges.join(', ')} Closed` : action==='PRICE'? `${labelRanges.join(', ')} Price ₹${priceVal}` : `Open ${labelRanges.join(', ')}`;

      // Update weekStaged with sport-scoped entries and overlap cleanup (only affect same sport)
      setWeekStaged(prev => {
        const updated: StagedToday[] = [];
        prev.forEach(entry => {
          // if existing entry is for different sport keep it
          if((entry as any).sport && (entry as any).sport !== sport){ updated.push(entry); return; }
          // handle overlap similar to global logic but per-sport
          const remaining = entry.hours.filter(h => !hours.includes(h));
          if(remaining.length){
            const rg = contiguousGroups(remaining);
            const label = rg.map(g=> `${idxToLabel(g[0])}–${idxToLabel(g[g.length-1]+1)}`).join(', ');
            updated.push({ ...entry, hours: remaining, scopeLabel: entry.action==='PRICE'? `${label} Price ₹${entry.price ?? ''}` : `${label} Closed` });
          }
        });
        updated.push({ id: stagedId, hours, action, price: priceVal, scopeLabel, sport });
        return updated;
      });

      // Persist into activeRange.hourStates (sport-scoped)
      setWeekRanges(prev => prev.map(r => {
        if(r.id !== activeRange.id) return r;
        const localHs: { [hour:number]: any } = { ...(r.hourStates||{}) };
        hours.forEach(h => {
          if(action === 'CLOSE') localHs[h] = { close: true, sport };
          else if(action === 'OPEN') delete localHs[h];
          else if(action === 'PRICE') localHs[h] = { prices: { '60': String(priceVal) }, sport };
        });
        return { ...r, hourStates: localHs };
      }));

      // Optimistically update weekSlots.multiSportData for provided hours
      setWeekSlots(prev => {
        const next = prev.map(s => ({ ...s, multiSportData: s.multiSportData ? { ...s.multiSportData } : {} }));
        hours.forEach(h => {
          if(h<0 || h>= next.length) return;
          const slot = next[h];
          if(!slot.multiSportData) slot.multiSportData = {};
          if(action === 'CLOSE') {
            slot.multiSportData[sport] = { status: 'closed' } as any;
          } else if(action === 'OPEN') {
            delete slot.multiSportData[sport];
          } else if(action === 'PRICE') {
            slot.multiSportData[sport] = { status: 'priced', price: priceVal } as any;
          }
          // also mark pending to show immediate change
          slot.pending = true;
          slot.pendingAction = action;
        });
        return next;
      });

      try{ toast.show('Staged per-sport week change', { kind:'success' }); }catch{}

      // Clear ephemeral selection if we used it
      if(!weekSelected.length && typeof idx === 'number'){
        // nothing
      } else {
        setWeekSelected([]);
      }
    } catch(e){ console.warn('addStagedPerSport', e); }
  };
  const removeStagedWeek=(id:string)=> setWeekStaged(p=> p.filter(x=> x.id!==id));
  const editStagedWeek=(id:string)=> { const item=weekStaged.find(s=> s.id===id); if(!item) return; setWeekSelected([...item.hours]); setWeekEditorMode(item.action==='OPEN'? 'OPEN' : (item.action==='CLOSE'? 'CLOSE' : 'PRICE')); const pStr=item.price? String(item.price):''; setWeekPriceInput(pStr); setWeekPriceHalfInput(pStr); setWeekPriceFullInput(''); setWeekEditingId(id); };
  const undoLastWeek=()=> setWeekStaged(p=> p.slice(0,-1));
  const quickCloseAllWeek=()=> { 
    if(!activeRange || activeRange.locked) return;
    const currentSport = selectedSports.length === 1 ? selectedSports[0] : null;
    // If hours are selected, only close those hours; otherwise close all open hours
    const hoursToClose = weekSelected.length > 0 
      ? weekSelected 
      : weekSlots.filter(s => s.status !== 'closed').map(s => s.idx);
    
    if(hoursToClose.length === 0) return;
    
    // Update hourStates
    setWeekRanges(prev => prev.map(r=> {
      if(r.id !== activeRange.id) return r;
      const hs = { ...r.hourStates };
      hoursToClose.forEach(i => {
        hs[i] = { close: true, sport: currentSport };
      });
      return { ...r, hourStates: hs };
    }));
    
    // Add staged entry so save captures it
    const stagedId = `close_${Date.now()}`;
    const groups = contiguousGroups(hoursToClose);
    const labelRanges = groups.map(g => `${idxToLabel(g[0])}–${idxToLabel(g[g.length-1]+1)}`);
    setWeekStaged(prev => [...prev, {
      id: stagedId,
      action: 'CLOSE' as const,
      hours: hoursToClose,
      scopeLabel: `${labelRanges.join(', ')} Closed`
    }]);
    
    // Update visual state immediately
    setWeekSlots(prev => {
      const next = prev.map(s => ({ ...s }));
      hoursToClose.forEach(h => {
        if(h >= 0 && h < next.length && next[h]) {
          next[h].status = 'closed';
          next[h].pending = true;
          next[h].pendingAction = 'CLOSE';
          delete next[h].price;
          delete next[h].pendingPrice;
        }
      });
      return next;
    });
    
    setWeekSelected([]);
  };
  const quickOpenAllWeek=()=> { 
    if(!activeRange || activeRange.locked) return;
    // If hours are selected, only open those hours; otherwise open all closed hours
    const hoursToOpen = weekSelected.length > 0 
      ? weekSelected 
      : weekSlots.filter(s => s.status === 'closed').map(s => s.idx);
    
    if(hoursToOpen.length === 0) return;
    
    // Update hourStates - remove close state for these hours
    setWeekRanges(prev => prev.map(r=> {
      if(r.id !== activeRange.id) return r;
      const hs = { ...r.hourStates };
      hoursToOpen.forEach(i => {
        delete hs[i];
      });
      return { ...r, hourStates: hs };
    }));
    
    // Add staged entry so save captures it
    const stagedId = `open_${Date.now()}`;
    const groups = contiguousGroups(hoursToOpen);
    const labelRanges = groups.map(g => `${idxToLabel(g[0])}–${idxToLabel(g[g.length-1]+1)}`);
    setWeekStaged(prev => [...prev, {
      id: stagedId,
      action: 'OPEN' as const,
      hours: hoursToOpen,
      scopeLabel: `Open ${labelRanges.join(', ')}`
    }]);
    
    // Update visual state immediately
    setWeekSlots(prev => {
      const next = prev.map(s => ({ ...s }));
      hoursToOpen.forEach(h => {
        if(h >= 0 && h < next.length && next[h]) {
          next[h].status = 'open';
          next[h].pending = true;
          next[h].pendingAction = 'OPEN';
          delete next[h].price;
          delete next[h].pendingPrice;
        }
      });
      return next;
    });
    
    setWeekSelected([]);
  };
  const quickSetBasePriceWeek=()=> { 
    if(!activeRange) return;
    const currentSport = selectedSports.length === 1 ? selectedSports[0] : null;
    // Check if current sport is locked
    if(activeRange.lockedSports && currentSport && activeRange.lockedSports.includes(currentSport)) {
      Alert.alert('Sport Locked', `This week range has already been saved for ${currentSport}. Please select a different week or sport.`);
      return;
    }
    // Prevent editing in All Sports mode
    if(selectedSports.length === 0) {
      Alert.alert('All Sports Mode', 'Please select a specific sport to set base price. "All Sports" mode is for viewing only.');
      return;
    }
    // Prevent editing when multiple sports selected
    if(selectedSportTypes.length > 1) {
      Alert.alert('Multiple Sports', 'Please select units from a single sport only.');
      return;
    }
    if(!weekBasePrice.trim()) return; 
    const priceValue = parseFloat(weekBasePrice) || 0;
    
    // 🔧 FIX: Use functional update to read LATEST hourStates and determine closed hours from there
    // This avoids stale closure issues with weekSlots
    setWeekRanges(prev => {
      const currentRange = prev.find(r => r.id === activeRange.id);
      if (!currentRange) return prev;
      
      // Deep copy hourStates to preserve existing data
      const hs: { [hour: number]: HourState } = {};
      Object.keys(currentRange.hourStates || {}).forEach(hourKey => {
        const hourNum = parseInt(hourKey, 10);
        hs[hourNum] = { ...currentRange.hourStates[hourNum] };
      });
      
      // Determine which hours to price:
      // - If weekSelected is populated, use those hours
      // - Otherwise, price all non-closed hours (determined from hourStates, NOT stale weekSlots)
      let hoursToPrice: number[];
      if (weekSelected.length > 0) {
        hoursToPrice = [...weekSelected];
      } else {
        // Get all hours that are NOT closed in hourStates
        hoursToPrice = [];
        for (let i = 0; i < HALF_SEGMENTS; i++) {
          const state = hs[i];
          // Skip if this hour is closed for current sport
          if (state?.close && (!state.sport || state.sport === currentSport)) {
            continue;
          }
          hoursToPrice.push(i);
        }
      }
      
      // Update only the selected hours with price
      hoursToPrice.forEach(h => {
        const existing = hs[h] || {};
        // Only update if this hour belongs to current sport or is unassigned
        // AND is not closed
        if (existing.close && (!existing.sport || existing.sport === currentSport)) {
          return; // Skip closed hours
        }
        if (!existing.sport || existing.sport === currentSport) {
          hs[h] = { prices: { '60': weekBasePrice }, sport: currentSport };
        }
      });
      
      return prev.map(r => r.id === activeRange.id ? { ...r, hourStates: hs } : r);
    });
    
    // Also update weekSlots visually using functional update
    setWeekSlots(prev => {
      const next = prev.map(s => ({ ...s }));
      // If weekSelected is populated, use those; otherwise use non-closed slots
      const hoursToUpdate = weekSelected.length > 0 
        ? weekSelected 
        : next.filter(s => s.status !== 'closed').map(s => s.idx);
      
      hoursToUpdate.forEach(h => {
        if (h < 0 || h >= next.length) return;
        const slot = next[h];
        if (!slot || slot.status === 'closed') return; // Don't overwrite closed slots
        slot.status = 'priced';
        slot.price = priceValue;
        slot.pendingPrice = priceValue;
        slot.pending = true;
        slot.pendingAction = 'PRICE';
      });
      return next;
    });
    
    // Add a staged entry so the Save button appears
    const stagedId = `base_price_${Date.now()}`;
    const hoursForStaged = weekSelected.length > 0 
      ? weekSelected 
      : Array.from({ length: HALF_SEGMENTS }, (_, i) => i);
    setWeekStaged(prev => [...prev, {
      id: stagedId,
      action: 'PRICE' as const,
      hours: hoursForStaged,
      price: priceValue,
      scopeLabel: weekSelected.length > 0 
        ? `Selected Hours - ₹${weekBasePrice}` 
        : `${currentSport} - All Open (₹${weekBasePrice})`
    }]);
    
    setWeekBasePrice('');
    setWeekSelected([]); // Clear selection after applying
  };
  const deleteAllWeekRules = async () => {
    if(!isValidISODate(startDate)) { Alert.alert('Week','Set a valid Start Date (YYYY-MM-DD) before resetting.'); return; }
    try {
      const weekStart = new Date(startDate);
      const weekEnd = new Date(computedWeekEnd);
      // Compute sport-filtered unit IDs inline (same logic as save)
      let filteredUnitIds = selectedUnitIds;
      if(layoutEnabled && selectedUnitIds.length && selectedSports.length > 0) {
        filteredUnitIds = selectedUnitIds.filter(unitId => {
          const unit = layoutUnits.find(u => u._id === unitId);
          if(!unit) return false;
          const unitSport = (unit.sportId?.name || unit.metadata?.sport || 'football').toLowerCase();
          const normalizedUnitSport = sportKey(unitSport);
          return selectedSports.includes(normalizedUnitSport);
        });
      }

      const rulesToDelete = existingRules.filter(r=> {
        // Only delete week mode rules
        if(r.mode && r.mode !== 'week') return false;
        const rs = new Date(r.date_start); const re = new Date(r.date_end);
        if(re < weekStart || rs > weekEnd) return false; // no overlap
        if(layoutEnabled && filteredUnitIds.length){
          if(r.unit && !filteredUnitIds.includes(r.unit)) return false;
          if(!r.unit) return false; // skip global rules when filtering by specific units
        }
        return true;
      });

      if(rulesToDelete.length === 0){
        if(Platform.OS === 'web') (window as any).alert('No rules in this week to delete.');
        else Alert.alert('No Rules', 'There are no rules for this week to delete.');
        return;
      }

      const closeRules = rulesToDelete.filter(r=> r.action==='CLOSE');
      const priceRules = rulesToDelete.filter(r=> r.action==='PRICE');
      const uniquePrices = [...new Set(priceRules.map(r=> r.price).filter(Boolean))];
      const priceList = uniquePrices.length > 0 ? uniquePrices.map(p=> `₹${p}`).join(', ') : 'None';

      const message = `This will delete all rules for the week ${startDate} → ${computedWeekEnd}:\n\n` +
        `• ${closeRules.length} Closed slot rule(s)\n` +
        `• ${priceRules.length} Price slot rule(s)\n` +
        `  Prices: ${priceList}\n\n` +
        `Total: ${rulesToDelete.length} rule(s) will be deleted.\n\nThis action cannot be undone.`;

      let confirmed = false;
      if(Platform.OS === 'web'){
        confirmed = (window as any).confirm(`Reset Week\n\n${message}\n\nClick OK to delete all, Cancel to abort.`);
      } else {
        await new Promise<void>((resolve)=>{
          Alert.alert('Reset Week', message, [
            { text:'Cancel', style:'cancel', onPress:()=> resolve() },
            { text:'Delete All', style:'destructive', onPress: ()=> { confirmed = true; resolve(); } }
          ]);
        });
      }

      if(confirmed){
        await Promise.all(rulesToDelete.map(r=> SlotsService.deleteRule(r._id).catch(()=> null)));
        const res = await SlotsService.listRules(); if(res.data?.rules) setExistingRules(res.data.rules);
        // reload concrete slots for the week
        try { const slotsRes = await SlotsService.listSlots({ from: startDate, to: computedWeekEnd }); if(Array.isArray(slotsRes.data?.slots)){ const byUnit: Record<string, any[]> = {}; slotsRes.data.slots.forEach((s:any)=> { const u = s.unit || 'legacy'; if(!byUnit[u]) byUnit[u]=[]; byUnit[u].push(s); }); setSlotsMap(byUnit); } } catch(e){ console.warn('Failed to reload slots after reset', e); }
        // clear staging and selection
        setWeekStaged([]); setWeekSelected([]); setWeekPriceInput(''); setWeekPriceHalfInput(''); setWeekPriceFullInput('');
        toast.show('Week rules reset', { kind:'success' });
      }
    } catch(e){ console.warn('deleteAllWeekRules', e); }
  };
  // Build time ranges from half-hour indices with UTC timezone conversion
  // FIXED: Now matches buildTodayRanges logic with full-day wrap detection
  const buildWeekRanges=(indices:number[])=> { 
    if(!indices.length) return []; 
    const sorted=[...indices].sort((a,b)=>a-b); 
    const ranges:any[]=[]; 
    
    // Use fixed IST offset like buildTodayRanges for consistency
    // IST is UTC+5:30, so subtract 330 minutes to convert IST → UTC
    const timezoneOffsetMinutes = -330;
    
    let rs=sorted[0]; 
    let prev=sorted[0]; 
    
    for(let i=1;i<sorted.length;i++){ 
      if(sorted[i]===prev+1){ 
        prev=sorted[i]; 
        continue;
      } 
      
      // Convert local (IST) time indices to UTC
      const startLocalMinutes = rs * 30;
      const endLocalMinutes = (prev + 1) * 30;
      const startUTCMinutes = startLocalMinutes + timezoneOffsetMinutes; // IST - 330 = UTC
      const endUTCMinutes = endLocalMinutes + timezoneOffsetMinutes;
      
      // Normalize to 0-1439 range (handle day wrapping)
      const startNormalized = ((startUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
      const endNormalized = ((endUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
      
      const sH = Math.floor(startNormalized / 60);
      const sM = startNormalized % 60;
      const eH = Math.floor(endNormalized / 60);
      const eM = endNormalized % 60;
      
      // Handle full-day wrap detection (same as buildTodayRanges)
      if (endNormalized === startNormalized && endLocalMinutes - startLocalMinutes >= 24 * 60) {
        // Full day: split into two ranges at midnight
        // Use "24:00" instead of "23:59" to avoid 1-minute gap when converting back to IST
        ranges.push({ 
          start: `${sH.toString().padStart(2,'0')}:${sM.toString().padStart(2,'0')}`, 
          end: '24:00' 
        });
        ranges.push({ 
          start: '00:00', 
          end: `${sH.toString().padStart(2,'0')}:${sM.toString().padStart(2,'0')}` 
        });
      } else {
        ranges.push({ 
          start: `${sH.toString().padStart(2,'0')}:${sM.toString().padStart(2,'0')}`, 
          end: `${eH.toString().padStart(2,'0')}:${eM.toString().padStart(2,'0')}` 
        }); 
      }
      rs=sorted[i]; 
      prev=sorted[i]; 
    } 
    
    // Final range
    const startLocalMinutes = rs * 30;
    const endLocalMinutes = (prev + 1) * 30;
    const startUTCMinutes = startLocalMinutes + timezoneOffsetMinutes;
    const endUTCMinutes = endLocalMinutes + timezoneOffsetMinutes;
    const startNormalized = ((startUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
    const endNormalized = ((endUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
    
    const sH = Math.floor(startNormalized / 60);
    const sM = startNormalized % 60;
    const eH = Math.floor(endNormalized / 60);
    const eM = endNormalized % 60;
    
    // Handle full-day wrap detection for final range
    if (endNormalized === startNormalized && endLocalMinutes - startLocalMinutes >= 24 * 60) {
      // Full day: split into two ranges at midnight
      // Use "24:00" instead of "23:59" to avoid 1-minute gap when converting back to IST
      ranges.push({ 
        start: `${sH.toString().padStart(2,'0')}:${sM.toString().padStart(2,'0')}`, 
        end: '24:00' 
      });
      ranges.push({ 
        start: '00:00', 
        end: `${sH.toString().padStart(2,'0')}:${sM.toString().padStart(2,'0')}` 
      });
    } else {
      ranges.push({ 
        start: `${sH.toString().padStart(2,'0')}:${sM.toString().padStart(2,'0')}`, 
        end: `${eH.toString().padStart(2,'0')}:${eM.toString().padStart(2,'0')}` 
      }); 
    }
    return ranges; 
  };
  const saveWeekChanges= async ()=> {
    console.log('🚀 SAVE WEEK CHANGES CALLED!');
    console.log('  startDate:', startDate);
    console.log('  selectedSports:', selectedSports);
    console.log('  weekStaged.length:', weekStaged.length);
    console.log('  activeRange exists:', !!activeRange);
    console.log('  activeRange.hourStates keys:', Object.keys(activeRange?.hourStates || {}).length);
    if(!isValidISODate(startDate)) { Alert.alert('Week','Set a valid Start Date (YYYY-MM-DD) before saving.'); return; }
    // Prevent saving in All Sports mode unless there are sport-scoped staged entries
    if(selectedSports.length === 0 && !weekStaged.some((s:any)=> !!s.sport)) {
      Alert.alert('All Sports Mode', 'Please select a specific sport to save changes. "All Sports" mode is for viewing only.');
      return;
    }
    // Prevent saving when multiple sports selected
    if(selectedSportTypes.length > 1) {
      Alert.alert('Multiple Sports', 'Please select units from a single sport only.');
      return;
    }
    
    // Compute sport-filtered unit IDs inline (cannot use sportFilteredUnitIds as it's defined later)
    let filteredUnitIds = selectedUnitIds;
    if(layoutEnabled && selectedUnitIds.length && selectedSports.length > 0) {
      filteredUnitIds = selectedUnitIds.filter(unitId => {
        const unit = layoutUnits.find(u => u._id === unitId);
        if(!unit) return false;
        const unitSport = (unit.sportId?.name || unit.metadata?.sport || 'football').toLowerCase();
        const normalizedUnitSport = sportKey(unitSport);
        return selectedSports.includes(normalizedUnitSport);
      });
    }
    
    // Convert activeRange.hourStates to weekStaged format if weekStaged is empty
    let effectiveStaged = weekStaged;
    console.log('🔍 SAVE DEBUG - weekStaged.length:', weekStaged.length, 'activeRange exists:', !!activeRange);
    
    // Since weekStaged now has our staged entry from quickSetBasePriceWeek, we can proceed with the normal flow
    // No need to convert hourStates anymore since staging is populated
    
    if(effectiveStaged.length === 0) {
      console.log('❌ No staged changes - returning early');
      toast.show('Nothing to save', { kind:'info' });
      return;
    }
    
    console.log('✅ Proceeding with save - effectiveStaged:', effectiveStaged.length, 'items');
    console.log('📋 effectiveStaged data:', JSON.stringify(effectiveStaged, null, 2));
    try {
      const token = await AsyncStorage.getItem('authToken'); 
      if(!token) {
        console.log('❌ No auth token found');
        return;
      }
      console.log('✅ Auth token exists');
      const weekEnd = computedWeekEnd; 
      if(!weekEnd) {
        console.log('❌ No weekEnd computed');
        return;
      }
      console.log('✅ weekEnd:', weekEnd);
      const bitMaskAll = 127; // Mon..Sun
      // Build delete set and reconstructed close for OPEN or PRICE carve-outs similar to today
      const deleteIds = new Set<string>();
      const openIdx = new Set<number>(); effectiveStaged.filter(s=> s.action==='OPEN').forEach(s=> s.hours.forEach(h=> openIdx.add(h)));
      const priceIdx = new Set<number>(); effectiveStaged.filter(s=> s.action==='PRICE').forEach(s=> s.hours.forEach(h=> priceIdx.add(h)));
      // staged CLOSE indices (we need to remove overlapping PRICE rules)
      const stagedCloseIdx = new Set<number>(); effectiveStaged.filter(s=> s.action==='CLOSE').forEach(s=> s.hours.forEach(h=> stagedCloseIdx.add(h)));
      const reconstructedClose:any[] = [];
      if(openIdx.size || priceIdx.size){
        existingRules.forEach(r=> {
          if(r.action!=='CLOSE') return;
          // Only process week mode rules
          if(r.mode && r.mode !== 'week') return;
          if(new Date(r.date_end) < new Date(startDate) || new Date(weekEnd) < new Date(r.date_start)) return; // no date overlap
          // SPORT FILTERED: Only process rules for selected sport units
          if(layoutEnabled && filteredUnitIds.length && r.unit && !filteredUnitIds.includes(r.unit)) return;
          // days overlap: any bit intersect with Mon..Sun (always true if r has any days). We'll still carve regardless.
          const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
          const covered:number[]=[]; ranges.forEach((tr:any)=> { 
            const istStart = convertUTCTimeToIST(tr.start); 
            const istEnd = convertUTCTimeToIST(tr.end); 
            const [sh,sm]=istStart.split(':').map(Number); 
            const [eh,em]=istEnd.split(':').map(Number); 
            const sIdx=sh*2 + (sm>=30?1:0); 
            let eIdx=eh*2 + (em>0? (em>=30?1:0):0); 
            // Handle midnight boundary - if end is 00:00, treat as end of day
            if (istEnd === '00:00') eIdx = HALF_SEGMENTS;
            // Handle wrap-around: if start >= end after IST conversion, it spans midnight
            if (eIdx <= sIdx && eIdx !== 0) {
              for(let i=sIdx;i<HALF_SEGMENTS;i++) covered.push(i);
              for(let i=0;i<eIdx;i++) covered.push(i);
            } else {
              for(let i=sIdx;i<eIdx && i<HALF_SEGMENTS;i++) covered.push(i);
            }
          });
          const remaining = covered.filter(i=> !openIdx.has(i) && !priceIdx.has(i));
          if(remaining.length !== covered.length){ deleteIds.add(r._id); if(remaining.length){ reconstructedClose.push({ action:'CLOSE', mode:'week', date_start:startDate, date_end:weekEnd, days_of_week: r.days_of_week || bitMaskAll, time_ranges: buildWeekRanges(remaining), exclusions: r.exclusions||[], ...(r.unit? {unit:r.unit}: {}) }); }
          }
        });
      }
      // If user staged CLOSE hours, ensure we also remove overlapping existing PRICE rules (carve them)
      if(stagedCloseIdx.size){
        existingRules.forEach(r=> {
          if(r.action!=='PRICE') return;
          // Only process week mode rules
          if(r.mode && r.mode !== 'week') return;
          if(new Date(r.date_end) < new Date(startDate) || new Date(weekEnd) < new Date(r.date_start)) return; // no date overlap
          if(layoutEnabled && filteredUnitIds.length && r.unit && !filteredUnitIds.includes(r.unit)) return;
          const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
          const covered:number[] = [];
          ranges.forEach((tr:any)=> { 
            const istStart = convertUTCTimeToIST(tr.start); 
            const istEnd = convertUTCTimeToIST(tr.end); 
            const [sh,sm]=istStart.split(':').map(Number); 
            const [eh,em]=istEnd.split(':').map(Number); 
            const sIdx=sh*2 + (sm>=30?1:0); 
            let eIdx=eh*2 + (em>0? (em>=30?1:0):0); 
            // Handle midnight boundary - if end is 00:00, treat as end of day
            if (istEnd === '00:00') eIdx = HALF_SEGMENTS;
            // Handle wrap-around: if start >= end after IST conversion, it spans midnight
            if (eIdx <= sIdx && eIdx !== 0) {
              for(let i=sIdx;i<HALF_SEGMENTS;i++) covered.push(i);
              for(let i=0;i<eIdx;i++) covered.push(i);
            } else {
              for(let i=sIdx;i<eIdx && i<HALF_SEGMENTS;i++) covered.push(i);
            }
          });
          const remaining = covered.filter(i=> !stagedCloseIdx.has(i));
          if(remaining.length !== covered.length){
            deleteIds.add(r._id);
            if(remaining.length){
              reconstructedClose.push({ action:'PRICE', mode:'week', price: r.price, date_start:startDate, date_end:weekEnd, days_of_week: r.days_of_week || bitMaskAll, time_ranges: buildWeekRanges(remaining), exclusions: r.exclusions||[], ...(r.unit? {unit:r.unit}: {}) });
            }
          }
        });
      }
      // If user staged PRICE hours, ensure we also remove overlapping existing PRICE rules (carve them) - PRICE can override PRICE
      if(priceIdx.size){
        existingRules.forEach(r=> {
          if(r.action!=='PRICE') return;
          // Only process week mode rules
          if(r.mode && r.mode !== 'week') return;
          if(new Date(r.date_end) < new Date(startDate) || new Date(weekEnd) < new Date(r.date_start)) return; // no date overlap
          if(layoutEnabled && filteredUnitIds.length && r.unit && !filteredUnitIds.includes(r.unit)) return;
          const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
          const covered:number[] = [];
          ranges.forEach((tr:any)=> { 
            const istStart = convertUTCTimeToIST(tr.start); 
            const istEnd = convertUTCTimeToIST(tr.end); 
            const [sh,sm]=istStart.split(':').map(Number); 
            const [eh,em]=istEnd.split(':').map(Number); 
            const sIdx=sh*2 + (sm>=30?1:0); 
            let eIdx=eh*2 + (em>0? (em>=30?1:0):0); 
            // Handle midnight boundary - if end is 00:00, treat as end of day
            if (istEnd === '00:00') eIdx = HALF_SEGMENTS;
            // Handle wrap-around: if start >= end after IST conversion, it spans midnight
            if (eIdx <= sIdx && eIdx !== 0) {
              for(let i=sIdx;i<HALF_SEGMENTS;i++) covered.push(i);
              for(let i=0;i<eIdx;i++) covered.push(i);
            } else {
              for(let i=sIdx;i<eIdx && i<HALF_SEGMENTS;i++) covered.push(i);
            }
          });
          const remaining = covered.filter(i=> !priceIdx.has(i));
          if(remaining.length !== covered.length){
            deleteIds.add(r._id);
            if(remaining.length){
              reconstructedClose.push({ action:'PRICE', mode:'week', price: r.price, date_start:startDate, date_end:weekEnd, days_of_week: r.days_of_week || bitMaskAll, time_ranges: buildWeekRanges(remaining), exclusions: r.exclusions||[], ...(r.unit? {unit:r.unit}: {}) });
            }
          }
        });
      }
      // Build base new rules list
      const baseRules:any[]=[];
      console.log('🏗️ Building base rules from effectiveStaged...');
      effectiveStaged.forEach(st=> {
        console.log('  Processing staged item:', st.id, 'action:', st.action, 'hours:', st.hours?.length || 0);
        if(st.action==='PRICE'){
          const ranges = buildWeekRanges(st.hours);
          console.log('    Built time ranges:', ranges);
          // Extract price from prices object (e.g., prices['60']) or use st.price directly
          const price = st.prices ? parseFloat(st.prices['60'] || '0') : st.price;
          const rule:any = { action:'PRICE', mode:'week', price, date_start:startDate, date_end:weekEnd, days_of_week: bitMaskAll, time_ranges: ranges, exclusions: [] };
          if((st as any).sport) rule._sport = (st as any).sport;
          baseRules.push(rule);
        }
      });
      console.log('📦 baseRules built:', baseRules.length, 'rules');
      // Aggregate CLOSE after excluding OPEN and PRICE overlaps
      const effectiveCloseIdx:number[] = Array.from(stagedCloseIdx).filter(i=> !openIdx.has(i) && !priceIdx.has(i)).sort((a,b)=> a-b);
      if(effectiveCloseIdx.length){ const closeRanges = buildWeekRanges(effectiveCloseIdx); baseRules.push({ action:'CLOSE', mode:'week', date_start:startDate, date_end:weekEnd, days_of_week: bitMaskAll, time_ranges: closeRanges, exclusions: [] }); }
      // Also add sport-scoped CLOSE rules for any staged CLOSE items that specify a sport
      effectiveStaged.filter(s=> s.action==='CLOSE' && (s as any).sport).forEach(s=> {
        const ranges = buildWeekRanges(s.hours);
        const r:any = { action:'CLOSE', mode:'week', date_start:startDate, date_end:weekEnd, days_of_week: bitMaskAll, time_ranges: ranges, exclusions: [] };
        r._sport = (s as any).sport;
        baseRules.push(r);
      });
      // Unit scoping (replicate to atomic units). Support per-staged-item sport scoping.
      let finalRules:any[] = [];
      const pushRuleForUnit = (rule:any, uid:string) => {
        finalRules.push({ ...rule, unit: uid });
      };
      const atomicFor = (ids:string[]) => Array.from(new Set(ids.flatMap(uid=> {
        const u = layoutUnits.find(x=> x._id===uid);
        if(!u) return [] as string[];
        if(u.kind==='UNIT') return [uid];
        return (u.childUnits||[]).map((c:any)=> String(c));
      })));

      baseRules.forEach(r=> {
        if(r._sport){
          // find units matching this sport (case-insensitive)
          const sportLower = (r._sport||'').toString().toLowerCase();
          const unitsForSport = layoutUnits.filter((u:any)=> {
            const unitSport = (u.sportId?.name || u.metadata?.sport || 'football').toString().toLowerCase();
            return unitSport === sportLower;
          }).map(u=> u._id);
          console.log('  ⚙️ Mapping sport', r._sport, '→ units found:', unitsForSport.length);
          if(unitsForSport.length){
            const atomic = atomicFor(unitsForSport);
            atomic.forEach(uid=> {
              const ruleWithMetadata = { ...r, metadata: { sport: r._sport } };
              delete ruleWithMetadata._sport;
              pushRuleForUnit(ruleWithMetadata, uid);
            });
          } else {
            // no units found - push as global (fallback)
            const ruleWithMetadata = { ...r, metadata: { sport: r._sport } };
            delete ruleWithMetadata._sport;
            finalRules.push(ruleWithMetadata);
          }
        } else if(layoutEnabled && filteredUnitIds.length){
          const atomicIds: string[] = atomicFor(filteredUnitIds);
          // Get sport from first unit to add metadata
          const firstUnit = layoutUnits.find((u:any)=> atomicIds.includes(u._id));
          const sportFromUnit = firstUnit ? (firstUnit.sportId?.name || firstUnit.metadata?.sport || 'football') : 'football';
          atomicIds.forEach(uid=> {
            const ruleWithMetadata = { ...r, metadata: { sport: sportFromUnit } };
            pushRuleForUnit(ruleWithMetadata, uid);
          });
        } else {
          finalRules.push(r);
        }
      });
      // Append reconstructed CLOSE segments from carve-outs
      if(reconstructedClose.length){
        reconstructedClose.forEach(rc=> {
          if(rc.unit) { 
            // Get sport from unit
            const rcUnit = layoutUnits.find((u:any)=> u._id === rc.unit);
            const rcSport = rcUnit ? (rcUnit.sportId?.name || rcUnit.metadata?.sport || 'football') : 'football';
            finalRules.push({ ...rc, metadata: { sport: rcSport } }); 
            return; 
          }
          if(layoutEnabled && filteredUnitIds.length){
            const atomicIds: string[] = Array.from(new Set(filteredUnitIds.flatMap(uid=> {
              const u = layoutUnits.find(x=> x._id===uid);
              if(!u) return [] as string[];
              if(u.kind==='UNIT') return [uid];
              return (u.childUnits||[]).map((c:any)=> String(c));
            })));
            const firstUnit = layoutUnits.find((u:any)=> atomicIds.includes(u._id));
            const sportFromUnit = firstUnit ? (firstUnit.sportId?.name || firstUnit.metadata?.sport || 'football') : 'football';
            atomicIds.forEach(uid=> finalRules.push({ ...rc, unit: uid, metadata: { sport: sportFromUnit } }));
          } else {
            finalRules.push({ ...rc, metadata: { sport: 'football' } });
          }
        });
      }
      // Perform deletes then creates
      console.log('🗑️ deleteIds:', deleteIds.size, '| finalRules:', finalRules.length);
  await Promise.all(Array.from(deleteIds).map(id=> SlotsService.deleteRule(id).catch(()=> null)));
  if(finalRules.length===0 && deleteIds.size===0){ 
        console.log('❌ EARLY RETURN: No effective changes');
        toast.show('No effective changes', { kind:'info' }); 
        return; 
      }
      console.log('✅ Changes detected, proceeding with save...');
  if(finalRules.length){ 
        console.log('📤 Creating rules:', finalRules.length, 'rules');
        console.log('First rule sample:', finalRules[0]);
        await SlotsService.createRules(finalRules); 
      }
      
      // Sync Slot documents for each day in the week range so bookable slots are created
      console.log('🔄 Syncing Slot documents for week range...');
      try {
        const weekStartD = new Date(startDate + 'T00:00:00.000Z');
        const weekEndD = new Date(weekEnd + 'T00:00:00.000Z');
        const allRulesForSync = finalRules;
        for (let d = new Date(weekStartD); d <= weekEndD; d.setUTCDate(d.getUTCDate() + 1)) {
          const dayISO = d.toISOString().slice(0, 10);
          console.log('  📅 Syncing day:', dayISO);
          try {
            await SlotsService.syncSlotsFromRules({
              date: dayISO,
              unitIds: filteredUnitIds,
              rules: allRulesForSync,
            });
          } catch (dayErr: any) {
            console.warn('  ⚠️ Sync failed for', dayISO, dayErr?.response?.data || dayErr?.message);
          }
        }
        console.log('✅ Week slot sync complete');
      } catch (syncErr: any) {
        console.error('❌ Week sync error:', syncErr?.message);
      }

      // Reload rules from backend
      console.log('📥 Reloading rules from backend...');
      const res = await SlotsService.listRules();
      console.log('📥 Loaded rules:', res.data?.rules?.length || 0);
      if(res.data?.rules) {
        console.log('First loaded rule:', res.data.rules[0]);
        setExistingRules(res.data.rules);
      }
      // Also reload concrete slots for the week so UI shows authoritative CLOSED/PRICE states
      try {
        const slotsRes = await SlotsService.listSlots({ from: startDate, to: weekEnd });
        if(Array.isArray(slotsRes.data?.slots)){
          const byUnit: Record<string, any[]> = {};
          slotsRes.data.slots.forEach((s:any)=> { const u = s.unit || 'legacy'; if(!byUnit[u]) byUnit[u]=[]; byUnit[u].push(s); });
          setSlotsMap(byUnit);
        }
      } catch(e){ console.warn('Failed to reload slots after save', e); }
      
      // Lock the current sport for this week range
      const currentSport = selectedSports[0];
      console.log('🔒 Locking sport:', currentSport, 'for range:', activeRange?.id);
      if(currentSport && activeRange) {
        setWeekRanges(prev => {
          const updated = prev.map(r => {
            if(r.id !== activeRange.id) return r;
            const currentLockedSports = r.lockedSports || [];
            const updatedLockedSports = !currentLockedSports.includes(currentSport)
              ? [...currentLockedSports, currentSport]
              : currentLockedSports;
            console.log('  Range', r.id, 'lockedSports:', currentLockedSports, '→', updatedLockedSports);
            return { ...r, lockedSports: updatedLockedSports };
          });
          return updated;
        });
      }
      
      // Clear hourStates after save so stale pending data doesn't persist into future operations
      if(activeRange) {
        setWeekRanges(prev => prev.map(r => r.id === activeRange.id ? { ...r, hourStates: {} } : r));
      }
      setWeekStaged([]); setWeekSelected([]);
      toast.show('Week changes saved', { kind:'success' });
    } catch(e:any){ Alert.alert('Week Save', e.response?.data?.error || e.message); }
  };
  // Detect category from hour indices for manual slot selections
  const detectCategoryFromHours = (hourIndices: number[]): string => {
    if (!hourIndices || hourIndices.length === 0) return 'custom';
    
    // Category hour ranges (matching applyCategoryPricing definitions)
    const offpeakRange = { start: 2, end: 11 };   // 1 AM - 6 AM
    const morningRange = { start: 12, end: 23 };  // 6 AM - 12 PM
    const afternoonRange = { start: 24, end: 35 }; // 12 PM - 6 PM
    const eveningRange = { start: 36, end: 47 };  // 6 PM - 12 AM
    
    const allInOffpeak = hourIndices.every(h => h >= offpeakRange.start && h <= offpeakRange.end);
    if (allInOffpeak) return 'offpeak';
    
    const allInMorning = hourIndices.every(h => h >= morningRange.start && h <= morningRange.end);
    if (allInMorning) return 'morning';
    
    const allInAfternoon = hourIndices.every(h => h >= afternoonRange.start && h <= afternoonRange.end);
    if (allInAfternoon) return 'afternoon';
    
    const allInEvening = hourIndices.every(h => h >= eveningRange.start && h <= eveningRange.end);
    if (allInEvening) return 'evening';
    
    // Spans multiple categories or midnight hours (0-1)
    return 'custom';
  };

  const toggleTodayHour=(i:number)=> { setTodaySelected(prev=> prev.includes(i)? prev.filter(x=> x!==i): [...prev,i].sort((a,b)=>a-b)); setShowTodayEditor(true); };
  const selectBlock=(from:number,to:number)=> { const range= from<=to? Array.from({length:(to-from+1)},(_,i)=> from+i): Array.from({length:(from-to+1)},(_,i)=> to+i); setTodaySelected(range); setShowTodayEditor(true); };
  // Evening: 6 PM - 1 AM = indices 36-47 + 0-1 (non-contiguous)
  const selectEveningFull=()=> { setTodaySelected([...Array.from({length:12},(_,i)=>36+i), 0, 1].sort((a,b)=>a-b)); setShowTodayEditor(true); };
  const clearTodaySelection=()=> { setTodaySelected([]); setEditingTodayId(undefined); if(stagedToday.length===0) setShowTodayEditor(false); };
  // moved: idxToLabel, contiguousGroups to utils/slots
  // Warn if staged PRICE overlaps staged CLOSE before save (non-blocking)
  const lastTodayConflictSig = React.useRef<string>('');
  useEffect(()=> {
    if(mode!== 'today') return;
    // Build sets of staged indices
    const priceIdx = new Set<number>();
    const closeIdx = new Set<number>();
    stagedToday.forEach(st=> {
      if(st.action==='PRICE') st.hours.forEach(h=> priceIdx.add(h));
      if(st.action==='CLOSE') st.hours.forEach(h=> closeIdx.add(h));
    });
    const overlaps = Array.from(priceIdx).filter(i=> closeIdx.has(i)).sort((a,b)=> a-b);
    const sig = overlaps.join(',');
    if(sig === lastTodayConflictSig.current) return;
    lastTodayConflictSig.current = sig;
    if(overlaps.length){
      const groups = contiguousGroups(overlaps);
      const label = groups.map(g=> `${idxToLabel(g[0])}–${idxToLabel(g[g.length-1]+1)}`).join(', ');
      toast.show(`Price overlaps Close at: ${label}. On save, Close will split and these slots will be priced.`, { kind:'info' });
    }
  }, [stagedToday, mode]);
  const addStagedToday=async (action:'CLOSE'|'PRICE'|'OPEN')=> {
    if(todaySelected.length===0) return;
    
    // Prevent staging when "All Sports" is selected (view-only mode)
    if(selectedSports.length === 0 && layoutEnabled && selectedUnitIds.length > 0) {
      Alert.alert('All Sports Mode', 'Please select a specific sport (basketball, turf, etc.) to create or edit rules. "All Sports" mode is for viewing only.');
      return;
    }
    
    const groups = contiguousGroups(todaySelected);
    // Previously we blocked single 30‑min blocks; now allow them.
    const hours=[...todaySelected];
    const id = editingTodayId || ('td-'+(stagedToday.length+1));
  // In split mode we still stage a single PRICE value (legacy behavior) using half first then full as fallback for preview consistency
  const priceVal= action==='PRICE'? parseFloat((footballSplitActive? (todayPriceHalfInput||todayPriceFullInput||todayPriceInput) : todayPriceInput) || '0') : undefined;
    // Confirmation: warn if changing existing state (open↔close↔price or price change)
  if(action && confirmTodayChanges){
      const changes: Record<string, number[]> = {};
      const keyFor=(from:'open'|'closed'|'priced', to:'OPEN'|'CLOSE'|'PRICE', fromPrice?:number)=> {
        if(from==='priced' && to==='PRICE') return `Price ${fromPrice||'-'} → ${priceVal||'-'}`;
        const map: any = { open:'Open', closed:'Closed', priced:'Price' };
        const toLbl = to==='OPEN'? 'Open' : (to==='CLOSE'? 'Closed' : (footballSplitActive && ((todayPriceHalfInput||'').trim() || (todayPriceFullInput||'').trim())? `Price (Half ${todayPriceHalfInput||'-'}/Full ${todayPriceFullInput||'-'})` : `Price ₹${priceVal||''}`));
        return `${map[from]} → ${toLbl}`;
      };
      hours.forEach(i=> {
        const s = todaySlots.find(t=> t.idx===i);
        if(!s) return;
        const from: 'open'|'closed'|'priced' = s.status;
        if(action==='OPEN' && from!=='open'){
          const k = keyFor(from,'OPEN');
          (changes[k]||(changes[k]=[])).push(i);
        } else if(action==='CLOSE' && from!=='closed'){
          const k = keyFor(from,'CLOSE');
          (changes[k]||(changes[k]=[])).push(i);
        } else if(action==='PRICE'){
          // consider change if from is not priced or price differs
          const fromPrice = (s.status==='priced'? (s.pendingPrice ?? s.price) : undefined);
          const isDiff = (from!=='priced') || (typeof priceVal==='number' && fromPrice!==undefined && priceVal!==fromPrice);
          if(isDiff){
            const k = keyFor(from,'PRICE', fromPrice);
            (changes[k]||(changes[k]=[])).push(i);
          }
        }
      });
      const changeKeys = Object.keys(changes);
      if(changeKeys.length){
        const lines = changeKeys.map(k=> {
          const idxs = changes[k].sort((a,b)=> a-b);
          const g = contiguousGroups(idxs);
          const label = g.map(x=> `${idxToLabel(x[0])}–${idxToLabel(x[x.length-1]+1)}`).join(', ');
          return `${k} • ${label}`;
        }).join('\n');
        const choice = await (async(): Promise<'cancel'|'apply'|'apply_noask'> => {
          if(Platform.OS==='web'){
            try {
              const w:any = (globalThis as any).window;
              if(w && typeof w.confirm==='function'){
                const ok:boolean = w.confirm(`Confirm Changes\n\n${lines}\n\nApply these changes?`);
                if(!ok) return 'cancel';
                const noask:boolean = w.confirm("Don't ask again today?\n\nOK = Don't ask today, Cancel = Ask again");
                return noask? 'apply_noask':'apply';
              }
            } catch{/* ignore; fallback below */}
          }
          return await new Promise<'cancel'|'apply'|'apply_noask'>(resolve=> {
            Alert.alert(
              'Confirm Changes',
              lines + '\n\nApply these changes?',
              [
                { text:'Cancel', style:'cancel', onPress:()=> resolve('cancel') },
                { text:'Apply', onPress:()=> resolve('apply') },
                { text:"Apply (Don't ask today)", onPress:()=> resolve('apply_noask') }
              ]
            );
          });
        })();
        if(choice==='cancel') return;
        if(choice==='apply_noask'){
          try {
            const key = `suppressConfirmToday:${todayISO}`;
            await AsyncStorage.setItem(key,'1');
          } catch {/* ignore */}
          setConfirmTodayChanges(false);
        }
      }
    }
    const labelRanges = groups.map(g=> `${idxToLabel(g[0])}–${idxToLabel(g[g.length-1]+1)}`);
    const scopeLabel= action==='CLOSE'? `${labelRanges.join(', ')} Closed` : action==='PRICE'? `${labelRanges.join(', ')} Price ₹${todayPriceInput}` : `Open ${labelRanges.join(', ')}`;
    // Determine if pricing currently closed slots (so we allow overriding closed visual)
    let overrideClosed=false;
    if(action==='PRICE'){
      overrideClosed = hours.some(hIdx=> {
        const cur = todaySlots.find(s=> s.idx===hIdx);
        return cur && cur.status==='closed';
      });
    }
    // If opening specific segments, collect overlapping existing CLOSE rule ids for deletion
    if(action==='OPEN'){
      const openSet = new Set(hours);
      const overlappingCloseIds: string[] = [];
      existingRules.forEach(r=> {
        if(r.action!=='CLOSE') return;
        if(new Date(r.date_start) > new Date(todayISO) || new Date(r.date_end) < new Date(todayISO)) return;
        const bit = 1 << (todayDowIndex-1);
        if((r.days_of_week & bit)===0) return;
        if(r.exclusions?.some((ex:any)=> new Date(ex).toISOString().slice(0,10)===todayISO)) return;
        // Expand rule's time ranges to half-hour indices
        const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
        let intersects = false;
        ranges.forEach((tr:any)=> {
          const [sh,sm]=tr.start.split(':').map(Number);
            const [eh,em]=tr.end.split(':').map(Number);
            const startIdx = sh*2 + (sm>=30?1:0);
            const endIdx = eh*2 + (em>0? (em>=30?1:0):0);
            for(let i=startIdx; i<endIdx && i<HALF_SEGMENTS; i++){
              if(openSet.has(i)) { intersects=true; break; }
            }
        });
        if(intersects) overlappingCloseIds.push(r._id);
      });
      if(overlappingCloseIds.length){
        setTodayDeletingIds(prev=> Array.from(new Set([...prev, ...overlappingCloseIds])));
      }
    }
  const finalizeStage=()=> { setTodaySelected([]); setTodayPriceInput(''); setTodayPriceHalfInput(''); setTodayPriceFullInput(''); };
    
    // Detect category from selected hours (for manual selections)
    const detectedCategory = detectCategoryFromHours(hours);
    console.log('🏷️ Manual selection - detected category:', detectedCategory, 'for hours:', hours.length, 'indices:', hours.slice(0, 3));
    
    // Normal staging path (editing or PRICE or CLOSE)
    if(editingTodayId){
      setStagedToday(p=> p.map(item=> item.id===editingTodayId? { ...item, id, hours, action, price:priceVal, scopeLabel, overrideClosed: action==='PRICE'? overrideClosed : item.overrideClosed, category: detectedCategory }: item));
      setEditingTodayId(undefined);
      console.log('✅ Updated existing staged item with category:', detectedCategory);
    } else {
      console.log('🔵 Adding to stagedToday:', action, 'hours:', hours.length, 'category:', detectedCategory, 'first hour:', hours[0]);
      setStagedToday(p=> [...p,{id,hours,action,price:priceVal,scopeLabel, overrideClosed, category: detectedCategory}]);
    }
    // Record split-mode per-slot overrides for info popup (optimistic): use editor dual inputs when present
    if(action==='PRICE' && footballSplitActive && ((todayPriceHalfInput||'').trim() || (todayPriceFullInput||'').trim())){
      const halfNum = (todayPriceHalfInput||'').trim()? parseFloat(todayPriceHalfInput): undefined;
      const fullNum = (todayPriceFullInput||'').trim()? parseFloat(todayPriceFullInput): undefined;
      setSplitPriceOverrides(prev=> {
        const next = { ...prev } as Record<number,{half?:number; full?:number}>;
        hours.forEach(h=> {
          const cur = next[h]||{};
          next[h] = { half: (halfNum!==undefined? halfNum : cur.half), full: (fullNum!==undefined? fullNum : cur.full) };
        });
        return next;
      });
    }
    finalizeStage();
  };
  const quickCloseAll=()=> {
    const fullHours = Array.from({length:HALF_SEGMENTS},(_,i)=>i);
    setStagedToday(prev=> {
      const existingIdx = prev.findIndex(x=> x.action==='CLOSE' && x.hours.length===HALF_SEGMENTS);
      if(existingIdx>=0){
        // toggle off existing full-day close (no confirmation needed)
        return prev.filter((_,i)=> i!==existingIdx);
      }
  const performAdd=()=> [...prev,{id:'td-'+(prev.length+1), hours:fullHours, action:'CLOSE' as const, scopeLabel:'All Day Closed'}];
      if(!confirmTodayChanges) return performAdd();
      // Build changes summary for confirm: Open/Price -> Closed across all hours
      const changes: Record<string, number[]> = {};
      fullHours.forEach(i=> {
        const s = todaySlots.find(t=> t.idx===i);
        if(!s) return;
        if(s.status!=='closed'){
          const fromLabel = s.status==='open'? 'Open' : 'Price';
          const k = `${fromLabel} → Closed`;
          (changes[k]||(changes[k]=[])).push(i);
        }
      });
      const keys = Object.keys(changes);
      if(!keys.length) return performAdd();
      const groupsStr = keys.map(k=> {
        const g = contiguousGroups(changes[k].sort((a,b)=> a-b));
        const label = g.map(x=> `${idxToLabel(x[0])}–${idxToLabel(x[x.length-1]+1)}`).join(', ');
        return `${k} • ${label}`;
      }).join('\n');
      const ask = async (): Promise<'cancel'|'apply'|'apply_noask'> => {
        if(Platform.OS==='web'){
          try { const w:any = (globalThis as any).window; if(w?.confirm){ const ok = w.confirm(`Confirm Changes\n\n${groupsStr}\n\nApply these changes?`); if(!ok) return 'cancel'; const noask = w.confirm("Don't ask again today?\n\nOK = Don't ask today, Cancel = Ask again"); return noask? 'apply_noask':'apply'; } } catch{}
        }
        return await new Promise(resolve=> {
          Alert.alert('Confirm Changes', groupsStr + '\n\nApply these changes?', [
            { text:'Cancel', style:'cancel', onPress:()=> resolve('cancel') },
            { text:'Apply', onPress:()=> resolve('apply') },
            { text:"Apply (Don't ask today)", onPress:()=> resolve('apply_noask') }
          ]);
        });
      };
      // We can't await inside setState; compute synchronously by returning prev; then schedule async state update
      (async()=> {
        const choice = await ask();
        if(choice==='cancel') return;
        if(choice==='apply_noask'){
          try { await AsyncStorage.setItem(`suppressConfirmToday:${todayISO}`,'1'); } catch{}
          setConfirmTodayChanges(false);
        }
  setStagedToday(cur=> [...cur,{id:'td-'+(cur.length+1), hours:fullHours, action:'CLOSE' as const, scopeLabel:'All Day Closed'}]);
      })();
      return prev; // temporary (async path will update)
    });
  };
  const quickOpenAll=()=> {
    const hours=Array.from({length:HALF_SEGMENTS},(_,i)=>i);
    setStagedToday(prev=> {
      const existingIdx = prev.findIndex(x=> x.action==='OPEN' && x.hours.length===HALF_SEGMENTS);
      if(existingIdx>=0){
        setTodayDeletingIds(ids=> []);
        return prev.filter((_,i)=> i!==existingIdx);
      }
      const performAdd=()=> {
        const closeIds = existingRules.filter(r=> r.action==='CLOSE' && new Date(r.date_start)<=new Date(todayISO) && new Date(r.date_end)>=new Date(todayISO) && (r.days_of_week & (1 << (todayDowIndex-1)))!==0 ).map(r=> r._id);
        setTodayDeletingIds(closeIds);
  return [...prev,{id:'td-'+(prev.length+1), hours, action:'OPEN' as const, scopeLabel:'All Day Open'}];
      };
      if(!confirmTodayChanges) return performAdd();
      const changes: Record<string, number[]> = {};
      hours.forEach(i=> {
        const s = todaySlots.find(t=> t.idx===i);
        if(!s) return;
        if(s.status!=='open'){
          const fromLabel = s.status==='closed'? 'Closed' : 'Price';
          const k = `${fromLabel} → Open`;
          (changes[k]||(changes[k]=[])).push(i);
        }
      });
      const keys = Object.keys(changes);
      if(!keys.length) return performAdd();
      const groupsStr = keys.map(k=> {
        const g = contiguousGroups(changes[k].sort((a,b)=> a-b));
        const label = g.map(x=> `${idxToLabel(x[0])}–${idxToLabel(x[x.length-1]+1)}`).join(', ');
        return `${k} • ${label}`;
      }).join('\n');
      const ask = async (): Promise<'cancel'|'apply'|'apply_noask'> => {
        if(Platform.OS==='web'){
          try { const w:any = (globalThis as any).window; if(w?.confirm){ const ok = w.confirm(`Confirm Changes\n\n${groupsStr}\n\nApply these changes?`); if(!ok) return 'cancel'; const noask = w.confirm("Don't ask again today?\n\nOK = Don't ask today, Cancel = Ask again"); return noask? 'apply_noask':'apply'; } } catch{}
        }
        return await new Promise(resolve=> {
          Alert.alert('Confirm Changes', groupsStr + '\n\nApply these changes?', [
            { text:'Cancel', style:'cancel', onPress:()=> resolve('cancel') },
            { text:'Apply', onPress:()=> resolve('apply') },
            { text:"Apply (Don't ask today)", onPress:()=> resolve('apply_noask') }
          ]);
        });
      };
      (async()=> {
        const choice = await ask();
        if(choice==='cancel') return;
        if(choice==='apply_noask'){
          try { await AsyncStorage.setItem(`suppressConfirmToday:${todayISO}`,'1'); } catch{}
          setConfirmTodayChanges(false);
        }
        setStagedToday(cur=> {
          const closeIds = existingRules.filter(r=> r.action==='CLOSE' && new Date(r.date_start)<=new Date(todayISO) && new Date(r.date_end)>=new Date(todayISO) && (r.days_of_week & (1 << (todayDowIndex-1)))!==0 ).map(r=> r._id);
          setTodayDeletingIds(closeIds);
          return [...cur,{id:'td-'+(cur.length+1), hours, action:'OPEN' as const, scopeLabel:'All Day Open'}];
        });
      })();
      return prev;
    });
  };
  const quickSetBasePrice=()=> { 
    console.log('🎯 quickSetBasePrice called - todayBasePrice:', todayBasePrice);
    if(!todayBasePrice.trim()) {
      console.log('❌ todayBasePrice is empty, returning');
      return; 
    }
    // Prevent setting base price when "All Sports" is selected
    if(selectedSports.length === 0 && layoutEnabled && selectedUnitIds.length > 0) {
      Alert.alert('All Sports Mode', 'Please select a specific sport to set base price. "All Sports" mode is for viewing only.');
      return;
    }
    const openSegs = todaySlots.filter(s=> s.status!=='closed').map(s=> s.idx);
    console.log('📊 openSegs count:', openSegs.length);
    console.log('📊 openSegs first 10:', openSegs.slice(0, 10));
    console.log('📊 openSegs last 10:', openSegs.slice(-10));
    console.log('📊 Current stagedToday.length:', stagedToday.length);
    
    const newStaged = {
      id:'td-'+(Date.now()), 
      hours:openSegs, 
      action:'PRICE' as const, 
      price:parseFloat(todayBasePrice), 
      scopeLabel:`All Open Segments Price ₹${todayBasePrice}`,
      category: 'base'  // Mark as base price
    };
    console.log('➕ Adding new staged item:', newStaged);
    console.log('  hours array length:', newStaged.hours.length);
    console.log('  price:', newStaged.price);
    console.log('🏷️ Category: base (base price for all open slots)');
    
    setStagedToday(p=> {
      const updated = [...p, newStaged];
      console.log('✅ Updated stagedToday.length:', updated.length);
      return updated;
    }); 
    setTodayBasePrice(''); 
    
    toast.show(`✅ Staged base price ₹${todayBasePrice} for ${openSegs.length} slots`, { kind: 'success' });
  };
  
  // Category-based pricing quick actions
  const applyCategoryPricing = (category: 'offpeak' | 'morning' | 'afternoon' | 'evening') => {
    console.log('🎯 applyCategoryPricing called for category:', category);
    
    if (!categoryPricing) {
      Alert.alert('No Pricing Configured', 'Please configure category pricing in the Slot Dashboard first.');
      return;
    }
    
    // Prevent when "All Sports" is selected
    if(selectedSports.length === 0 && layoutEnabled && selectedUnitIds.length > 0) {
      Alert.alert('All Sports Mode', 'Please select a specific sport to apply pricing. "All Sports" mode is for viewing only.');
      return;
    }
    
    const categoryData = categoryPricing[category];
    if (!categoryData || !categoryData.finalPrice) {
      Alert.alert('Invalid Category', `No pricing configured for ${category}`);
      return;
    }
    
    // Define time ranges for each category (half-hour indices)
    let hours: number[] = [];
    let label = '';
    
    switch (category) {
      case 'offpeak': // 1 AM - 6 AM = indices 2-11 (1:00 to 5:30)
        hours = Array.from({length:10}, (_, i) => 2 + i);
        label = '🌙 Off Peak (1-6 AM)';
        console.log('   → Offpeak hours:', hours);
        break;
      case 'morning': // 6 AM - 12 PM = indices 12-23
        hours = Array.from({length:12}, (_, i) => 12 + i);
        label = '☀️ Morning (6 AM-12 PM)';
        console.log('   → Morning hours:', hours);
        console.log('   → First hour (index 12):', 12, '= 6:00 AM IST');
        console.log('   → Last hour (index 23):', 23, '= 11:30 AM IST');
        break;
      case 'afternoon': // 12 PM - 6 PM = indices 24-35
        hours = Array.from({length:12}, (_, i) => 24 + i);
        label = '🌤️ Afternoon (12-6 PM)';
        console.log('   → Afternoon hours:', hours);
        break;
      case 'evening': // 6 PM - 1 AM = indices 36-47, 0-1
        const eveningPM = Array.from({length:12}, (_, i) => 36 + i); // 36-47 (6 PM - 12 AM)
        const eveningAM = [0, 1]; // 12 AM - 1 AM
        hours = [...eveningPM, ...eveningAM];
        label = '🌆 Evening (6 PM-1 AM)';
        console.log('   → Evening hours:', hours);
        break;
    }
    
    console.log('🎯 Total hours selected for', category, ':', hours.length);
    console.log('🎯 Hour indices:', hours);
    
    // Filter only open slots in this time range
    const openHours = hours.filter(h => {
      const slot = todaySlots.find(s => s.idx === h);
      return slot && slot.status !== 'closed';
    });
    
    console.log('🎯 Open hours (filtered):', openHours.length, '/', hours.length);
    
    if (openHours.length === 0) {
      Alert.alert('No Open Slots', `All slots in ${label} are already closed.`);
      return;
    }
    
    console.log(`\n🏷️ ========== APPLYING CATEGORY PRICING ==========`);
    console.log('  Category:', category);
    console.log('  Label:', label);
    console.log('  Price:', categoryData.finalPrice);
    console.log('  Hours being selected:', openHours);
    console.log('  Hours affected:', openHours.length);
    console.log('  Time range indices:', openHours.slice(0, 5), '...');
    
    setStagedToday(p => [...p, {
      id: 'td-' + (p.length + 1),
      hours: openHours,
      action: 'PRICE',
      price: categoryData.finalPrice,
      scopeLabel: `${label} Price ₹${categoryData.finalPrice}`,
      category: category  // Store category (offpeak/morning/afternoon/evening)
    }]);
    
    console.log('✅ Category pricing staged:', category);
    console.log('🏁 ========================================\n');
    
    toast.show(`✅ Applied ${label} pricing: ₹${categoryData.finalPrice}/hr`, { kind: 'success' });
  };
  
  const removeStagedToday=(id:string)=> { setStagedToday(p=> p.filter(x=> x.id!==id)); if(editingTodayId===id){ setEditingTodayId(undefined); setTodaySelected([]); setShowTodayEditor(false);} };
  const editStagedToday=(id:string)=> { const item=stagedToday.find(s=> s.id===id); if(!item) return; setTodaySelected([...item.hours]); setTodayEditorMode(item.action==='OPEN'? 'OPEN': (item.action==='CLOSE'? 'CLOSE':'PRICE')); const pStr = item.price? String(item.price):''; setTodayPriceInput(pStr); setTodayPriceHalfInput(pStr); setTodayPriceFullInput(''); setEditingTodayId(id); setShowTodayEditor(true); };
  const editAppliedToday=(id:string)=> {
    const item = appliedToday.find(a=> a.id===id);
    if(!item) return;
    setTodaySelected([...item.hours]);
  setTodayEditorMode(item.action==='OPEN'? 'OPEN': (item.action==='CLOSE'? 'CLOSE':'PRICE'));
  const pStr2 = item.price? String(item.price):'';
  setTodayPriceInput(pStr2);
  setTodayPriceHalfInput(pStr2);
  setTodayPriceFullInput('');
    // Stage it for editing (keep originalRuleId so we can replace)
    setStagedToday([{ ...item, originalRuleId:item.originalRuleId }]);
    setAppliedToday(prev=> prev.filter(x=> x.id!==id));
    setEditingTodayId(item.id);
    setShowTodayEditor(true);
  };
  const deleteAppliedToday=(id:string)=> {
    const target = appliedToday.find(a=> a.id===id);
    if(!target){ setAppliedToday(p=> p.filter(x=> x.id!==id)); return; }
    if(target.originalRuleId){
      (async()=> {
  try { if(target.originalRuleId) { await SlotsService.deleteRule(target.originalRuleId as string); } const res = await SlotsService.listRules(); if(res.data?.rules) setExistingRules(res.data.rules); rebuildAppliedToday(); } catch(e) { /* ignore */ } finally { setAppliedToday(p=> p.filter(x=> x.id!==id)); }
      })();
    } else {
      setAppliedToday(p=> p.filter(x=> x.id!==id));
    }
  };
  const deleteAllTodayRules= async ()=> {
    try {
      const bitMask = (1 << (todayDowIndex-1));
      const rulesToDelete = existingRules.filter(r=> {
        if(new Date(r.date_start) > new Date(todayISO) || new Date(r.date_end) < new Date(todayISO)) return false;
        if((r.days_of_week & bitMask)===0) return false;
        if(r.exclusions?.some((ex:any)=> new Date(ex).toISOString().slice(0,10)===todayISO)) return false;
        const layoutEnabled = selectedUnitIds.length > 0;
        if(layoutEnabled){
          const currentSportType = selectedSports.length === 1 ? selectedSports[0] : null;
          if(currentSportType){
            const rSport = r.sportType || (r.unit? layoutUnits.find((u:any)=> u._id===r.unit)?.metadata?.sport : null) || null;
            if(rSport !== currentSportType) return false;
          }
        }
        return true;
      });
      
      // Always allow reset even if no rules exist (to clean up orphaned slots)
      const closeRules = rulesToDelete.filter(r=> r.action==='CLOSE');
      const priceRules = rulesToDelete.filter(r=> r.action==='PRICE');
      const uniquePrices = [...new Set(priceRules.map(r=> r.price).filter(Boolean))];
      const priceList = uniquePrices.length > 0 ? uniquePrices.map(p=> `₹${p}`).join(', ') : 'None';
      
      const message = rulesToDelete.length > 0 
        ? `This will delete all rules and slots for today:\n\n` +
          `• ${closeRules.length} Closed slot rule(s)\n` +
          `• ${priceRules.length} Price slot rule(s)\n` +
          `  Prices: ${priceList}\n\n` +
          `Total: ${rulesToDelete.length} rule(s) will be deleted.\n\n` +
          `All associated slot documents will also be removed.\n\n` +
          `This action cannot be undone.`
        : `This will delete all slots for today.\n\n` +
          `No rules found for today, but any orphaned slots will be cleaned up.\n\n` +
          `This action cannot be undone.`;
      
      let confirmed = false;
      if(Platform.OS === 'web') {
        confirmed = (window as any).confirm(`Reset Today\n\n${message}\n\nClick OK to delete all, Cancel to abort.`);
      } else {
        await new Promise<void>((resolve) => {
          Alert.alert(
            'Reset Today',
            message,
            [
              { text: 'Cancel', style: 'cancel', onPress: () => resolve() },
              { 
                text: 'Delete All', 
                style: 'destructive',
                onPress: () => { confirmed = true; resolve(); }
              }
            ]
          );
        });
      }
      
      if(confirmed) {
        console.log('\n🗑️ ========== RESET TODAY STARTED ==========');
        console.log('📅 Date:', todayISO);
        console.log('🏀 Sport filter:', selectedSports.length === 1 ? selectedSports[0] : 'All sports');
        console.log('📋 Rules to delete:', rulesToDelete.length);
        if(rulesToDelete.length > 0) {
          console.log('🔍 Rule details:', rulesToDelete.map(r => ({ id: r._id, price: r.price, action: r.action, unit: r.unit })));
        }
        
        // Step 1: Delete SlotRules if any exist
        if(rulesToDelete.length > 0) {
          console.log('\n🗑️ Step 1: Deleting SlotRules from database...');
          const deleteResults = await Promise.all(rulesToDelete.map(r => 
            SlotsService.deleteRule(r._id)
              .then(res => ({ success: true, id: r._id, res }))
              .catch(err => ({ success: false, id: r._id, error: err.message }))
          ));
          const successCount = deleteResults.filter(r => r.success).length;
          const failCount = deleteResults.filter(r => !r.success).length;
          console.log('✅ Deleted:', successCount, 'SlotRules');
          if (failCount > 0) {
            console.error('❌ Failed to delete:', failCount, 'SlotRules');
            console.error('Failed deletes:', deleteResults.filter(r => !r.success));
          }
        } else {
          console.log('\n⏭️ Step 1: No SlotRules to delete (already clean or orphaned slots)');
        }
        
        // Step 2: Always delete Slot documents for today's date
        // This handles both: (a) slots from deleted rules, (b) orphaned slots from old dates
        console.log('\n🔄 Step 2: Deleting Slot documents for today...');
        try {
          // Calculate sport-filtered units (same logic as saveTodayChanges)
          const localSportFilteredUnitIds = layoutEnabled && selectedSports.length === 1
            ? layoutUnits.filter(u => 
                u.sportId?.name === selectedSports[0] || 
                u.metadata?.sport === selectedSports[0]
              ).map(u => u._id)
            : [];
          
          // Get unit IDs based on sport filter
          let unitIdsToReset = [];
          
          if(layoutEnabled && localSportFilteredUnitIds.length > 0) {
            // Sport-specific reset: use filtered units
            unitIdsToReset = localSportFilteredUnitIds;
            console.log('📦 Sport-filtered reset');
            console.log('🏀 Sport:', selectedSports[0]);
            console.log('📦 Units:', unitIdsToReset.length);
          } else if(rulesToDelete.length > 0) {
            // Rules existed: use units from rules
            unitIdsToReset = [...new Set(rulesToDelete.map(r => r.unit).filter(Boolean))];
            console.log('📦 Units from deleted rules:', unitIdsToReset.length);
          } else {
            // No rules, no sport filter: reset ALL units for this date
            console.log('📦 Resetting ALL units (no filter)');
            unitIdsToReset = selectedUnitIds.map(id => id.toString());
          }
          
          console.log('📅 Date:', todayISO);
          console.log('🔍 Unit IDs to reset:', unitIdsToReset.length, 'units');
          
          if(unitIdsToReset.length > 0) {
            console.log('🌐 Calling API: resetSlotsForDate...');
            const syncResult = await SlotsService.resetSlotsForDate({
              date: todayISO,
              unitIds: unitIdsToReset
            });
            console.log('✅ SLOT DELETE SUCCESS');
            console.log('📊 Deleted:', syncResult.data?.deleted || 0, 'slot documents');
          } else {
            console.log('⚠️ No units identified for reset');
          }
        } catch(resetErr) {
          console.error('❌ Slot deletion failed!');
          console.error('Error details:', resetErr);
          console.error('Error message:', resetErr.message);
          console.error('Error response:', resetErr.response?.data);
        }
        
        console.log('\n🔄 Step 3: Refreshing UI state...');
        const res = await SlotsService.listRules();
        console.log('📋 Fetched existing rules:', res.data?.rules?.length || 0);
        if(res.data?.rules) setExistingRules(res.data.rules);
        rebuildAppliedToday();
        setAppliedToday([]);
        setStagedToday([]);
        setTodaySelected([]);
        setShowTodayEditor(false);
        console.log('✅ UI state cleared');
        console.log('🏁 ========== RESET TODAY COMPLETED ==========\n');
        
        // Clear dashboard sent sport since we're resetting
        try {
          await AsyncStorage.removeItem('dashboardSentSport');
          console.log('Cleared dashboard sent sport after reset');
        } catch (err) {
          console.error('Failed to clear dashboard sent sport:', err);
        }
      }
    } catch(e) { /* ignore */ }
  };
  // moved: buildTodayRanges to utils/slots
  const saveTodayChanges= async ()=> {
    console.log('\n💾 ========== SAVE & APPLY CHANGES STARTED ==========');
    console.log('📊 Initial state:');
    console.log('  stagedToday.length:', stagedToday.length);
    console.log('  todayDeletingIds.length:', todayDeletingIds.length);
    console.log('  stagedToday items:', stagedToday.map(s => ({ action: s.action, price: s.price, hours: s.hours.length })));
    
    if(stagedToday.length===0 && todayDeletingIds.length===0) {
      console.log('⚠️ Nothing to save - exiting');
      return;
    }
    
    // Prevent saving when "All Sports" is selected (view-only mode)
    if(selectedSports.length === 0 && layoutEnabled && selectedUnitIds.length > 0) {
      console.log('❌ All Sports mode - cannot save');
      Alert.alert('All Sports Mode', 'Please select a specific sport to create or edit rules. "All Sports" mode is for viewing only.');
      return;
    }
    
    try {
      console.log('\n🔑 Step 1: Getting auth token...');
      const token = await AsyncStorage.getItem('authToken');
      if(!token) {
        console.error('❌ No auth token found!');
        return;
      }
      console.log('✅ Auth token found');
      
      console.log('\n🔍 Step 2: Filtering units by sport...');
      console.log('  layoutEnabled:', layoutEnabled);
      console.log('  selectedSports:', selectedSports);
      console.log('  selectedUnitIds:', selectedUnitIds.length);
      
      // Compute sport-filtered unit IDs inline (the global sportFilteredUnitIds is defined later in the file)
      let localSportFilteredUnitIds = selectedUnitIds;
      if(layoutEnabled && selectedUnitIds.length && selectedSports.length > 0) {
        localSportFilteredUnitIds = selectedUnitIds.filter(unitId => {
          const unit = layoutUnits.find(u => u._id === unitId);
          if(!unit) return false;
          const unitSport = (unit.sportId?.name || unit.metadata?.sport || 'football').toLowerCase();
          const normalizedUnitSport = sportKey(unitSport);
          return selectedSports.includes(normalizedUnitSport);
        });
      }
      
      console.log('✅ Unit filtering complete:', {
        selectedSports,
        selectedUnitIds: selectedUnitIds.length,
        localSportFilteredUnitIds: localSportFilteredUnitIds.length,
        layoutEnabled
      });
      
      // Helper: Convert UTC time (from database) to local time index (0-47)
      const utcTimeToLocalIndex = (utcHour: number, utcMin: number): number => {
        const utcMinutes = utcHour * 60 + utcMin;
        const timezoneOffsetMinutes = new Date().getTimezoneOffset();
        const localMinutes = utcMinutes - timezoneOffsetMinutes;
        const normalized = ((localMinutes % 1440) + 1440) % 1440;
        return Math.floor(normalized / 30);
      };
      
      // CATEGORY PRESERVATION: Identify which categories are being edited
      const editingCategories = new Set<string>();
      stagedToday.forEach(st => {
        const cat = st.category || 'base';
        editingCategories.add(cat);
      });
      
      console.log('📋 Categories being edited:', Array.from(editingCategories));
      
      // CATEGORY PRESERVATION: Filter existing rules for today's date and current sport
      const todayRules = existingRules.filter(r => {
        if(new Date(r.date_start) > new Date(todayISO) || new Date(r.date_end) < new Date(todayISO)) return false;
        if((r.days_of_week & (1 << (todayDowIndex-1))) === 0) return false;
        if(r.exclusions?.some((ex:any)=> new Date(ex).toISOString().slice(0,10)===todayISO)) return false;
        // Filter by sport/unit
        if(layoutEnabled && localSportFilteredUnitIds.length && r.unit && !localSportFilteredUnitIds.includes(r.unit)) return false;
        return true;
      });
      
      // CATEGORY PRESERVATION: Separate rules into editing vs preserving
      const rulesToPreserve = todayRules.filter(r => {
        const ruleCategory = r.metadata?.category || 'base';
        return !editingCategories.has(ruleCategory);
      });
      
      const rulesToProcess = todayRules.filter(r => {
        const ruleCategory = r.metadata?.category || 'base';
        return editingCategories.has(ruleCategory);
      });
      
      console.log('🔒 Preserving rules from other categories:', rulesToPreserve.length);
      console.log('⚙️ Processing rules from editing categories:', rulesToProcess.length);
      
      // CRITICAL FIX: Only delete rules from categories being edited
      // Do NOT delete preserved rules - they stay in database!
      const deleteIds = new Set<string>(todayDeletingIds);
      rulesToProcess.forEach(r => {
        deleteIds.add(r._id);
      });
      
      console.log('🗑️  Rules to delete (editing categories only):', deleteIds.size);
      
      // Delete only rules from editing categories
      await Promise.all(Array.from(deleteIds).map(id=> SlotsService.deleteRule(id).catch(()=> null)));
      // Handle partial OPEN: reconstruct remaining closed portions
      const openStaged = stagedToday.filter(s=> s.action==='OPEN');
      const openIdx = new Set<number>(); openStaged.forEach(s=> s.hours.forEach(h=> openIdx.add(h)));
      const bitMask = (1 << (todayDowIndex-1));
      const reconstructedClose:any[] = [];
  // PRICE should override CLOSE too: gather all PRICE indices staged in this session
  const priceStaged = stagedToday.filter(s=> s.action==='PRICE');
  const priceIdx = new Set<number>(); priceStaged.forEach(s=> s.hours.forEach(h=> priceIdx.add(h)));
  // Also gather any staged CLOSE indices (we will subtract PRICE/OPEN from them later when creating final CLOSE rules)
  const stagedCloseIdx = new Set<number>();
  stagedToday.filter(s=> s.action==='CLOSE').forEach(s=> s.hours.forEach(h=> stagedCloseIdx.add(h)));
      
      // Process OPEN actions: carve out opened hours from existing CLOSE rules (only from editing categories)
      if(openIdx.size){
        rulesToProcess.forEach(r=> {
          if(r.action!=='CLOSE') return;
          const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
          const covered:number[]=[];
          ranges.forEach((tr:any)=> {
            const [sh,sm]=tr.start.split(':').map(Number); const [eh,em]=tr.end.split(':').map(Number);
            let startIdx = utcTimeToLocalIndex(sh, sm);
            let endIdx = utcTimeToLocalIndex(eh, em);
            if (endIdx === startIdx && (sh !== eh || sm !== em)) endIdx = HALF_SEGMENTS; // Full day wrap
            if (endIdx <= startIdx) {
              for(let i=startIdx;i<HALF_SEGMENTS;i++) covered.push(i);
              for(let i=0;i<endIdx;i++) covered.push(i);
            } else {
              for(let i=startIdx;i<endIdx && i<HALF_SEGMENTS;i++) covered.push(i);
            }
          });
          const remaining = covered.filter(i=> !openIdx.has(i));
          if(remaining.length !== covered.length){
            // mark original rule for deletion
            deleteIds.add(r._id);
            if(remaining.length){
              // Preserve category from original rule
              const originalCategory = r.metadata?.category || 'none';
              reconstructedClose.push({ action:'CLOSE', date_start: todayISO, date_end: todayISO, days_of_week: bitMask, time_ranges: buildTodayRanges(remaining), exclusions: [], metadata: { category: originalCategory }, ...(r.unit? {unit:r.unit}: {}) });
            }
          }
        });
      }
      
      // Process staged CLOSE actions: delete overlapping existing PRICE rules (only from editing categories)
      if(stagedCloseIdx.size){
        rulesToProcess.forEach(r=> {
          if(r.action!=='PRICE') return;
          const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
          const covered:number[]=[];
          ranges.forEach((tr:any)=> {
            const [sh,sm]=tr.start.split(':').map(Number); const [eh,em]=tr.end.split(':').map(Number);
            let startIdx = utcTimeToLocalIndex(sh, sm);
            let endIdx = utcTimeToLocalIndex(eh, em);
            if (endIdx === startIdx && (sh !== eh || sm !== em)) endIdx = HALF_SEGMENTS; // Full day wrap
            if (endIdx <= startIdx) {
              for(let i=startIdx;i<HALF_SEGMENTS;i++) covered.push(i);
              for(let i=0;i<endIdx;i++) covered.push(i);
            } else {
              for(let i=startIdx;i<endIdx && i<HALF_SEGMENTS;i++) covered.push(i);
            }
          });
          const remaining = covered.filter(i=> !stagedCloseIdx.has(i));
          if(remaining.length !== covered.length){
            // Delete overlapped PRICE rule; reconstruct leftover (non-closed) part
            deleteIds.add(r._id);
            if(remaining.length){
              reconstructedClose.push({ action:'PRICE', price: r.price, date_start: todayISO, date_end: todayISO, days_of_week: bitMask, time_ranges: buildTodayRanges(remaining), exclusions: [], ...(r.unit? {unit:r.unit}: {}) });
            }
          }
        });
      }
      
      // Process staged PRICE actions: delete overlapping existing PRICE and CLOSE rules (only from editing categories)
      if(priceIdx.size){
        rulesToProcess.forEach(r=> {
          if(r.action!=='PRICE' && r.action!=='CLOSE') return;
          const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
          const covered:number[]=[];
          ranges.forEach((tr:any)=> {
            const [sh,sm]=tr.start.split(':').map(Number); const [eh,em]=tr.end.split(':').map(Number);
            let startIdx = utcTimeToLocalIndex(sh, sm);
            let endIdx = utcTimeToLocalIndex(eh, em);
            if (endIdx === startIdx && (sh !== eh || sm !== em)) endIdx = HALF_SEGMENTS; // Full day wrap
            if (endIdx <= startIdx) {
              for(let i=startIdx;i<HALF_SEGMENTS;i++) covered.push(i);
              for(let i=0;i<endIdx;i++) covered.push(i);
            } else {
              for(let i=startIdx;i<endIdx && i<HALF_SEGMENTS;i++) covered.push(i);
            }
          });
          const remaining = covered.filter(i=> !priceIdx.has(i));
          if(remaining.length !== covered.length){
            // Delete overlapped rule; reconstruct leftover (non-priced) part
            deleteIds.add(r._id);
            if(remaining.length){
              if(r.action==='CLOSE'){
                const originalCategory = r.metadata?.category || 'none';
                reconstructedClose.push({ action:'CLOSE', date_start: todayISO, date_end: todayISO, days_of_week: bitMask, time_ranges: buildTodayRanges(remaining), exclusions: [], metadata: { category: originalCategory }, ...(r.unit? {unit:r.unit}: {}) });
              } else {
                const originalCategory = r.metadata?.category || 'base';
                reconstructedClose.push({ action:'PRICE', price: r.price, date_start: todayISO, date_end: todayISO, days_of_week: bitMask, time_ranges: buildTodayRanges(remaining), exclusions: [], metadata: { category: originalCategory }, ...(r.unit? {unit:r.unit}: {}) });
              }
            }
          }
        });
      }
  await Promise.all(Array.from(deleteIds).map(id=> SlotsService.deleteRule(id).catch(()=> null)));
      const baseRules:any[]=[];
      // 1) Add PRICE rules as staged
      stagedToday.forEach(st=> {
        if(st.action!=='PRICE') return;
        console.log('🔍 Processing staged PRICE item:', { 
          hours_length: st.hours.length, 
          hours_first_10: st.hours.slice(0, 10), 
          price: st.price,
          category: st.category 
        });
        const ranges = buildTodayRanges(st.hours);
        console.log('  Generated ranges:', ranges.length, 'ranges');
        console.log('  First range:', ranges[0]);
        console.log('  Last range:', ranges[ranges.length - 1]);
        const ruleMetadata = { category: st.category || 'base' };  // Preserve category
        baseRules.push({ action: 'PRICE', price: st.price, date_start: todayISO, date_end: todayISO, days_of_week: bitMask, time_ranges: ranges, exclusions: [], metadata: ruleMetadata });
        console.log(`📋 Base rule created with category: ${ruleMetadata.category}, price: ${st.price}, hours: ${st.hours.length}`);
      });
      // 2) Aggregate staged CLOSE hours but exclude any OPEN/PRICE overlaps
      const effectiveCloseIdx:number[] = Array.from(stagedCloseIdx).filter(i=> !openIdx.has(i) && !priceIdx.has(i)).sort((a,b)=> a-b);
      if(effectiveCloseIdx.length){
        const closeRanges = buildTodayRanges(effectiveCloseIdx);
        // Extract category from staged CLOSE items
        const closeStagedItems = stagedToday.filter(s=> s.action==='CLOSE');
        const closeCategory = closeStagedItems.length > 0 ? (closeStagedItems[0].category || 'none') : 'none';
        const closeMetadata = { category: closeCategory };
        console.log(`📋 CLOSE rule created with category: ${closeCategory}, hours: ${effectiveCloseIdx.length}`);
        baseRules.push({ action:'CLOSE', date_start: todayISO, date_end: todayISO, days_of_week: bitMask, time_ranges: closeRanges, exclusions: [], metadata: closeMetadata });
      }
      let finalRules = baseRules;
      // Get sport from first unit to add metadata
      const firstUnit = layoutEnabled && localSportFilteredUnitIds.length 
        ? layoutUnits.find((u:any)=> localSportFilteredUnitIds.includes(u._id))
        : null;
      const sportFromUnit = firstUnit ? (firstUnit.sportId?.name || firstUnit.metadata?.sport || 'football') : 'football';
      
      if(layoutEnabled && localSportFilteredUnitIds.length){
        if(localSportFilteredUnitIds.length===1){
          finalRules = baseRules.map(r=> ({ ...r, unit: localSportFilteredUnitIds[0], metadata: { sport: sportFromUnit, ...r.metadata } }));
        } else {
          finalRules = [];
            localSportFilteredUnitIds.forEach(uid=> {
              baseRules.forEach(r=> finalRules.push({ ...r, unit: uid, metadata: { sport: sportFromUnit, ...r.metadata } }));
            });
        }
      } else {
        // No units selected - add metadata to base rules
        finalRules = baseRules.map(r=> ({ ...r, metadata: { sport: sportFromUnit, ...r.metadata } }));
      }
      if(reconstructedClose.length){
        reconstructedClose.forEach(rc=> {
          if(rc.unit){ finalRules.push({ ...rc, metadata: { sport: sportFromUnit, ...rc.metadata } }); }
          else if(layoutEnabled && localSportFilteredUnitIds.length){
            if(localSportFilteredUnitIds.length===1) finalRules.push({ ...rc, unit: localSportFilteredUnitIds[0], metadata: { sport: sportFromUnit, ...rc.metadata } }); 
            else localSportFilteredUnitIds.forEach(uid=> finalRules.push({ ...rc, unit: uid, metadata: { sport: sportFromUnit, ...rc.metadata } }));
          } else finalRules.push({ ...rc, metadata: { sport: sportFromUnit, ...rc.metadata } });
        });
      }
      
      // CATEGORY PRESERVATION: Don't recreate preserved rules - they already exist!
      // Only create NEW rules from editing categories
      console.log('\n📝 Step 3: Creating SlotRules for editing categories only...');
      console.log('  New rules to create:', finalRules.length);
      console.log('  Preserved rules (already in DB, not recreated):', rulesToPreserve.length);
      
      // Convert preserved rules to sync format
      const preservedRulesForCreation = rulesToPreserve.map(r => ({
        action: r.action,
        price: r.price,
        date_start: r.date_start,
        date_end: r.date_end,
        days_of_week: r.days_of_week,
        time_ranges: r.time_ranges,
        exclusions: r.exclusions || [],
        metadata: r.metadata || {},
        ...(r.unit ? { unit: r.unit } : {})
      }));
      
      // For sync, we need ALL rules (preserved + new)
      const allRulesForSync = [...finalRules, ...preservedRulesForCreation];
      
      console.log('  Total rules for sync:', allRulesForSync.length);
      console.log('  Total rules to create:', finalRules.length);
      console.log('  Sport:', sportFromUnit);
      console.log('  Units involved:', localSportFilteredUnitIds);
      console.log('  Date:', todayISO);
      console.log('  Sample rules:', finalRules.slice(0, 3).map(r => ({ 
        action: r.action, 
        price: r.price, 
        unit: r.unit,
        metadata: r.metadata,
        time_ranges: r.time_ranges?.slice(0, 2)
      })));
      
      console.log('\n🏷️ Category Distribution:');
      const categoryCount = finalRules.reduce((acc, r) => {
        const cat = r.metadata?.category || 'none';
        acc[cat] = (acc[cat] || 0) + 1;
        return acc;
      }, {});
      Object.entries(categoryCount).forEach(([cat, count]) => {
        console.log(`  ${cat}: ${count} rules`);
      });
      
      if(finalRules.length){
        console.log('🌐 Calling API: createRules...');
        const createResult = await SlotsService.createRules(finalRules as any);
        console.log('✅ API Response:', createResult.data);
        console.log('  Created rules:', createResult.data?.rules?.length || 'unknown');
        
        // Sync Slot documents to match SlotRule changes
        console.log('\n🔄 Step 4: Syncing Slot documents...');
        try {
          const syncPayload = {
            date: todayISO,
            unitIds: localSportFilteredUnitIds,
            rules: allRulesForSync  // FIXED: Use ALL rules including preserved ones
          };
          
          console.log('\n📤 SYNC REQUEST PAYLOAD:');
          console.log('  Date:', syncPayload.date);
          console.log('  Unit IDs:', syncPayload.unitIds);
          console.log('  Rules count:', syncPayload.rules.length);
          console.log('  - New rules:', finalRules.length);
          console.log('  - Preserved rules:', preservedRulesForCreation.length);
          console.log('  First rule for sync:', {
            action: allRulesForSync[0]?.action,
            price: allRulesForSync[0]?.price,
            unit: allRulesForSync[0]?.unit,
            time_ranges: allRulesForSync[0]?.time_ranges
          });
          
          console.log('\n🌐 Calling API: syncSlotsFromRules...');
          const syncResult = await SlotsService.syncSlotsFromRules(syncPayload);
          
          console.log('\n✅ Slot sync SUCCESS');
          console.log('📊 Sync response:', {
            success: syncResult.data?.success,
            updated: syncResult.data?.updated,
            fullResponse: syncResult.data
          });
          
          if(syncResult.data?.updated === 0) {
            console.log('⚠️ WARNING: Sync updated 0 slots!');
            console.log('   Expected to update slots for', localSportFilteredUnitIds.length, 'units');
            console.log('   Date sent:', todayISO);
          } else {
            console.log('🎉 Successfully updated', syncResult.data?.updated, 'slots!');
          }
        } catch(syncErr) {
          console.error('❌ Slot sync FAILED!');
          console.error('Error details:', syncErr);
          console.error('Error message:', syncErr.message);
          console.error('Error response:', syncErr.response?.data);
          // Don't fail the save, just log
        }
      }
      console.log('\n🔄 Step 5: Refreshing UI state...');
      const res = await SlotsService.listRules();
      console.log('📋 Fetched existing rules:', res.data?.rules?.length || 0);
      if(res.data?.rules) {
        setExistingRules(res.data.rules);
        // STATE SYNC FIX: Wait for state to settle before rebuilding UI
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      // Build applied list (include pseudo OPEN entries)
      rebuildAppliedToday();
      const pseudoOpens = stagedToday.filter(st=> st.action==='OPEN');
      if(pseudoOpens.length){
        console.log('  Adding pseudo OPEN entries:', pseudoOpens.length);
        setAppliedToday(prev=> [...prev, ...pseudoOpens.map(po=> ({ ...po, id: po.id+'_po', isPseudoOpen:true }))]);
      }
      console.log('  Clearing staged changes...');
      setStagedToday([]); setTodayDeletingIds([]); setTodaySelected([]); setShowTodayEditor(false); setEditingTodayId(undefined);
      console.log('✅ UI state updated');
      console.log('🏁 ========== SAVE & APPLY CHANGES COMPLETED ==========\n');
    } catch(e){
      console.error('\n❌❌❌ SAVE FAILED WITH ERROR! ❌❌❌');
      console.error('Error type:', e.constructor.name);
      console.error('Error message:', e.message);
      console.error('Error stack:', e.stack);
      console.error('Full error:', e);
      console.error('🏁 ========== SAVE & APPLY CHANGES FAILED ==========\n');
    }
  };
  const undoLastToday=()=> setStagedToday(p=> p.slice(0,-1));

  // ==== Custom Mode Rule Builder State (5-part plan) ====
  type CustomStagedRule = { id:string; action:'CLOSE'|'PRICE'|'OPEN'; price?:number; priceHalf?:number; priceFull?:number; date_start:string; date_end:string; days:number[]; hours:number[]; timeRanges:{start:string; end:string;}[]; exclusions:string[]; unit?:string };
  const [customDays,setCustomDays] = useState<number[]>([1,2,3,4,5]); // Mon-Fri default
  const [customHours,setCustomHours] = useState<number[]>([]);
  const [customAction,setCustomAction] = useState<'CLOSE'|'PRICE'|'OPEN'|undefined>();
  const [customPrice,setCustomPrice] = useState('');
  const [customPriceHalf,setCustomPriceHalf] = useState('');
  const [customPriceFull,setCustomPriceFull] = useState('');
  const [customBasePrice,setCustomBasePrice] = useState('');
  const [customBasePriceHalf,setCustomBasePriceHalf] = useState('');
  const [customBasePriceFull,setCustomBasePriceFull] = useState('');
  const [customExclusions,setCustomExclusions] = useState(''); // comma-separated YYYY-MM-DD
  const [customStaged,setCustomStaged] = useState<CustomStagedRule[]>([]);
  const [customSlots,setCustomSlots] = useState<TodaySlot[]>(Array.from({length:HALF_SEGMENTS},(_,i)=> ({idx:i,status:'open'})));
  const [existingRules,setExistingRules] = useState<any[]>([]); // fetched for conflict display
  // Point 3: Track last applied weekday and weekend prices
  const [lastWeekdayPrice,setLastWeekdayPrice] = useState<string>('');
  const [lastWeekendPrice,setLastWeekendPrice] = useState<string>('');
  // rebuild today slots after existingRules declared - refresh when sport filter or selected units change
  useEffect(()=> { if(mode==='today'){ rebuildTodaySlots(); rebuildAppliedToday(); } }, [existingRules, stagedToday, mode, selectedSports, selectedUnitIds, layoutUnits]);
  // rebuild custom slots when staged rules change
  const rebuildCustomSlots = () => {
    console.log('🔄 Rebuilding custom slots from', customStaged.length, 'staged rules');
    const base:TodaySlot[] = Array.from({length:HALF_SEGMENTS},(_,i)=> ({idx:i,status:'open'}));
    // Apply staged rules - only those with showInTimeline: true
    const visibleRules = customStaged.filter((rule: any) => rule.showInTimeline === true);
    console.log('  📊 Visible rules (showInTimeline=true):', visibleRules.length, '/', customStaged.length);
    
    visibleRules.forEach(rule=> {
      console.log('  Applying rule:', rule.action, 'to', rule.hours.length, 'hours');
      // Point 6: Determine if this rule applies to weekdays (Mon-Fri) or weekend (Sat-Sun)
      const isWeekdayRule = rule.days.some(d => d >= 1 && d <= 5);
      const isWeekendRule = rule.days.some(d => d === 0 || d === 6);
      
      rule.hours.forEach(idx=> {
        const slot = base[idx];
        if(!slot) return;
        slot.pending = true;
        slot.pendingAction = rule.action;
        if(rule.action==='CLOSE'){
          slot.status='closed';
          delete slot.price;
          delete slot.pendingPrice;
        } else if(rule.action==='OPEN'){
          // OPEN can override closed slots - that's the point of OPEN action
          slot.status='open';
          delete slot.price;
          delete slot.pendingPrice;
        } else if(rule.action==='PRICE'){
          // PRICE respects closed status (won't override closed)
          // But later rules override earlier, so if OPEN came after CLOSE, slot is already open
          if(slot.status==='closed') return;
          slot.status='priced';
          // Point 6: Track weekday and weekend prices separately
          if(isWeekdayRule){
            (slot as any).weekdayPrice = rule.price;
          }
          if(isWeekendRule){
            (slot as any).weekendPrice = rule.price;
          }
          if(footballSplitActive){
            slot.pendingPrice = rule.priceHalf || rule.priceFull; // Use first available for badge
            slot.price = rule.priceHalf || rule.priceFull;
            (slot as any).priceHalf = rule.priceHalf;
            (slot as any).priceFull = rule.priceFull;
          } else {
            slot.pendingPrice = rule.price;
            slot.price = rule.price;
          }
        }
      });
    });
    console.log('✅ Rebuild complete. Sample slots:', base.slice(12, 20).map(s => ({ idx: s.idx, status: s.status, price: s.price })));
    setCustomSlots(base);
  };
  useEffect(()=> { if(mode==='custom') rebuildCustomSlots(); }, [customStaged, mode, footballSplitActive]);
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
  const [deletedBackup,setDeletedBackup] = useState<any[] | null>(null);
  const undoTimerRef = React.useRef<any>(null);
  const loadExistingRule = (er:any) => {
  if(selectMode) return; // ignore edit while selecting
    const days:number[] = []; for(let i=0;i<7;i++){ if(er.days_of_week & (1<<i)) days.push(i+1); }
    setStartDate(er.date_start.slice(0,10)); setEndDate(er.date_end.slice(0,10)); setCustomDays(days); setCustomAction(er.action); setCustomPrice(er.price? String(er.price):''); setCustomExclusions(er.exclusions?.map((d:string)=> d.slice(0,10)).join(',')||'');
    let hours:number[]=[]; if(er.time_ranges && er.time_ranges.length){ er.time_ranges.forEach((tr:any)=> { const [sh]=tr.start.split(':').map(Number); const [eh]=tr.end.split(':').map(Number); for(let x=sh; x<eh; x++) hours.push(x); }); } else { hours=[...HOURS]; }
    setCustomHours(hours); setEditingRuleId(er._id); setLockOverride(false); scrollToTopWeb();
  };

  useEffect(()=> { // fetch existing rules when entering custom mode
    (async()=> {
      if(mode!=='custom') return;
      try { const res = await SlotsService.listRules(); if(res.data?.rules) setExistingRules(res.data.rules); } catch(e){ /* silent */ }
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
    // Use half-hour segment indices (0-47 for 48 segments)
    if(preset==='all') {
      hours = Array.from({length:48},(_,i)=>i); // All 48 half-hour slots
    } else if(preset==='peak') {
      // Evening 6PM-11:30PM = indices 36-47 (18:00 to 23:30)
      hours = Array.from({length:12},(_,i)=>36+i); // 36 to 47
    } else if(preset==='morning') {
      // Morning 6AM-10AM = indices 12-19 (6:00 to 9:30)
      hours = Array.from({length:8},(_,i)=>12+i); // 12 to 19
    } else if(preset==='offpeak') {
      // Off-peak: 12AM-6AM (0-11) and 10AM-6PM (20-35)
      const early = Array.from({length:12},(_,i)=>i); // 0 to 11
      const midday = Array.from({length:16},(_,i)=>20+i); // 20 to 35
      hours = [...early, ...midday];
    }
    const currentSig = [...customHours].sort((a,b)=>a-b).join(',');
    const newSig = [...hours].sort((a,b)=>a-b).join(',');
    if(currentSig === newSig){
      // Toggle off if already exactly selected
      setCustomHours([]);
      setCustomAction(undefined);
      setCustomPrice('');
      setCustomPriceHalf('');
      setCustomPriceFull('');
      setEditingRuleId(undefined);
    } else {
      setCustomHours(hours);
      // Check if a rule exists for these hours and load it for editing
      const existingRule = customStaged.find(r => {
        const rHoursSig = [...r.hours].sort((a,b)=>a-b).join(',');
        return rHoursSig === newSig && r.date_start === startDate && r.date_end === endDate;
      });
      if (existingRule) {
        // Load existing rule for editing
        setEditingRuleId(existingRule.id);
        setCustomAction(existingRule.action);
        if (existingRule.action === 'PRICE') {
          setCustomPrice(existingRule.price ? String(existingRule.price) : '');
          setCustomPriceHalf(existingRule.priceHalf ? String(existingRule.priceHalf) : '');
          setCustomPriceFull(existingRule.priceFull ? String(existingRule.priceFull) : '');
        }
      } else {
        // New selection - clear action and prices
        setCustomAction(undefined);
        setCustomPrice('');
        setCustomPriceHalf('');
        setCustomPriceFull('');
        setEditingRuleId(undefined);
      }
    }
  };
  
  const quickSetCustomBasePrice = () => {
    if(!startDate || !endDate){ 
      Alert.alert('Dates','Set start and end date first'); 
      return; 
    }
    if(footballSplitActive){
      if(!customBasePriceHalf?.trim() && !customBasePriceFull?.trim()){ 
        Alert.alert('Price','Enter half or full base price'); 
        return; 
      }
      // Create base rule for ALL hours
      const allHours = Array.from({length:HALF_SEGMENTS},(_,i)=>i);
      const priceHalf = customBasePriceHalf?.trim() ? parseFloat(customBasePriceHalf) : undefined;
      const priceFull = customBasePriceFull?.trim() ? parseFloat(customBasePriceFull) : undefined;
      const baseRule: CustomStagedRule = {
        id: editingRuleId || `temp-${Date.now()}`,
        action: 'PRICE',
        priceHalf,
        priceFull,
        date_start: startDate,
        date_end: endDate,
        days: customDays.length > 0 ? customDays : [1,2,3,4,5,6,7],
        hours: allHours,
        timeRanges: [],
        exclusions: []
      };
      if(editingRuleId){
        setCustomStaged(prev => prev.map(r => r.id === editingRuleId ? baseRule : r));
        setEditingRuleId(undefined);
      } else {
        setCustomStaged(prev => [...prev, baseRule]);
      }
      // Clear inputs
      setCustomBasePriceHalf('');
      setCustomBasePriceFull('');
      setCustomHours([]);
      setCustomAction(undefined);
    } else {
      if(!customBasePrice?.trim()){ 
        Alert.alert('Price','Enter base price'); 
        return; 
      }
      // Create base rule for ALL hours
      const allHours = Array.from({length:HALF_SEGMENTS},(_,i)=>i);
      const price = parseFloat(customBasePrice);
      const baseRule: CustomStagedRule = {
        id: editingRuleId || `temp-${Date.now()}`,
        action: 'PRICE',
        price,
        date_start: startDate,
        date_end: endDate,
        days: customDays.length > 0 ? customDays : [1,2,3,4,5,6,7],
        hours: allHours,
        timeRanges: [],
        exclusions: []
      };
      if(editingRuleId){
        setCustomStaged(prev => prev.map(r => r.id === editingRuleId ? baseRule : r));
        setEditingRuleId(undefined);
      } else {
        setCustomStaged(prev => [...prev, baseRule]);
      }
      // Clear inputs
      setCustomBasePrice('');
      setCustomHours([]);
      setCustomAction(undefined);
    }
  };
  
  // moved: buildRangesFromHours to utils/slots
  const stageCustomRule = async () => {
    console.log('🔵 stageCustomRule called', { customAction, customHours: customHours.length, customDays });
    // Point 2: If specific sport selected (not All Sports), date range is mandatory
    if(!isAllSportsSelected && (!startDate || !endDate)){
      Alert.alert('Date Range Required','Please select Start and End date when a specific sport is selected');
      return;
    }
    if(!startDate||!endDate){ Alert.alert('Dates','Provide start & end date'); return; }
    if(!/^\d{4}-\d{2}-\d{2}$/.test(startDate)||!/^\d{4}-\d{2}-\d{2}$/.test(endDate)){ Alert.alert('Dates','Invalid date format'); return; }
    if(new Date(startDate) > new Date(endDate)){ Alert.alert('Dates','Start cannot be after End'); return; }
    if(!customAction){ console.log('❌ No action selected'); Alert.alert('Action','Select Close, Price, or Open'); return; }
    if(customAction==='PRICE'){
      if(footballSplitActive){
        if((!customPriceHalf || !customPriceHalf.trim()) && (!customPriceFull || !customPriceFull.trim())){ 
          Alert.alert('Price','Enter half or full price'); 
          return; 
        }
      } else {
        if(!customPrice || !customPrice.trim()){ 
          Alert.alert('Price','Enter price'); 
          return; 
        }
      }
    }
    if(customDays.length===0){ Alert.alert('Days','Select at least one day'); return; }
    if(customHours.length===0){ Alert.alert('Hours','Select hours or use a shortcut'); return; }
    // Exclusions validation
    let exclusionRaw = customExclusions.split(',').map(s=> s.trim()).filter(Boolean);
    const exclusionsOutside:string[]=[]; const validExclusions:string[]=[];
    exclusionRaw.forEach(d=> { if(/^\d{4}-\d{2}-\d{2}$/.test(d)){ if(new Date(d) < new Date(startDate) || new Date(d) > new Date(endDate)) exclusionsOutside.push(d); else validExclusions.push(d);} });
    if(exclusionsOutside.length){ Alert.alert('Exclusions',`Ignored outside range: ${exclusionsOutside.join(', ')}`); }
    const ranges=buildRangesFromHalfHours(customHours);
    console.log('📋 Time ranges built:', ranges);
    // CONFLICT DETECTION COMPLETELY DISABLED
    // Allow overlapping rules - last-write-wins in rebuildCustomSlots
    // Later rules in the array will override earlier rules for the same hours
    console.log('✅ No conflict check - staging rule directly (override allowed)');
    // Determine focal unit (canvas selected or single selection) for base rule - SPORT FILTERED
    let baseUnit: string | undefined = undefined;
    if(layoutEnabled){
      if(selectedCanvasUnit && sportFilteredUnitIds.includes(selectedCanvasUnit)) baseUnit = selectedCanvasUnit;
      else if(sportFilteredUnitIds.length===1) baseUnit = sportFilteredUnitIds[0];
    }
    // Handle split pricing or regular pricing
    let rulePrice: number | undefined;
    let rulePriceHalf: number | undefined;
    let rulePriceFull: number | undefined;
    
    if(customAction === 'PRICE') {
      if(footballSplitActive) {
        if(customPriceHalf.trim()) rulePriceHalf = parseFloat(customPriceHalf);
        if(customPriceFull.trim()) rulePriceFull = parseFloat(customPriceFull);
        // For backward compatibility, use half price as main price if set
        rulePrice = rulePriceHalf || rulePriceFull;
      } else {
        rulePrice = parseFloat(customPrice);
      }
    }
    
    const baseRule:CustomStagedRule={ 
      id: editingRuleId || (`temp-${Date.now()}`), 
      action:customAction, 
      price: rulePrice, 
      priceHalf: rulePriceHalf,
      priceFull: rulePriceFull,
      date_start:startDate, 
      date_end:endDate, 
      days:[...customDays], 
      hours:[...customHours], 
      timeRanges:ranges, 
      exclusions: validExclusions, 
      unit: baseUnit 
    };
    // Replicate across selected units if applyAllUnits
  const replicated:CustomStagedRule[] = [baseRule]; // replication removed
    let next:CustomStagedRule[] = customStaged.slice();
    if(editingRuleId){
      // Remove original being edited then add replicas
      next = next.filter(r=> r.id!==editingRuleId && !r.id.startsWith(editingRuleId+'-u'));
      setEditingRuleId(undefined);
    }
    next = next.concat(replicated);
    console.log('✅ Staging rule:', baseRule.action, 'Hours:', baseRule.hours.length, 'Total rules after:', next.length);
    setCustomStaged(next); // conflicts no longer displayed; we prevent before staging
  setLockOverride(false);
  setCustomConflicts([]);
    // reset transient selections except date range & days; optionally retain price
    setCustomHours([]); setCustomAction(undefined); 
    if(!(retainLastPrice && customAction==='PRICE')) {
      setCustomPrice('');
      setCustomPriceHalf('');
      setCustomPriceFull('');
    } 
  };

  // Apply a pricing rule for a group (weekdays/weekend) or a single day within the current start/end range.
  const applyGroupPricing = async (opts: { type: 'group' | 'day'; group?: 'weekdays' | 'weekend'; day?: number; price: string }) => {
    try {
      console.log('🎯 applyGroupPricing called:', opts);
      console.log('  customHours.length:', customHours.length);
      console.log('  startDate:', startDate, 'endDate:', endDate);
      
      // Point 2: If specific sport selected, date range is mandatory
      if(!isAllSportsSelected && (!startDate || !endDate)){
        Alert.alert('Date Range Required','Please select Start and End date when a specific sport is selected');
        return;
      }
      // Require dates
      if(!startDate || !endDate){ 
        Alert.alert('Dates Required','Please set start and end date first'); 
        return; 
      }
      // Require hours selected
      if(customHours.length === 0){ 
        Alert.alert('Hours Required','Please select hours from the timeline below before applying price'); 
        return; 
      }

      // Determine days array
      let days: number[] = [];
      if(opts.type === 'group'){
        if(opts.group === 'weekdays') days = [1,2,3,4,5];
        else days = [6,7];
      } else if(opts.type === 'day' && opts.day){
        days = [opts.day];
      }

      console.log('  ✅ Validation passed. Days:', days);

      // Remove existing staged rules that overlap the same date range and intersect days
      setCustomStaged(prev => prev.filter(r => {
        const sameRange = r.date_start === startDate && r.date_end === endDate;
        if(!sameRange) return true;
        // if no intersection, keep
        const intersect = r.days.some((d:number)=> days.includes(d));
        return !intersect; // remove ones that intersect
      }));

      // Prepare rule payload in local inputs then call stageCustomRule
      setCustomDays(days);
      setCustomAction('PRICE');
      setCustomPrice(opts.price);
      // Track weekday and weekend prices for convenience links
      if(opts.type === 'group' && opts.group === 'weekdays'){
        setLastWeekdayPrice(opts.price);
      }
      if(opts.type === 'group' && opts.group === 'weekend'){
        setLastWeekendPrice(opts.price);
      }
      console.log('  📝 Calling stageCustomRule...');
      // Call stageCustomRule immediately - no delay needed
      stageCustomRule();
    } catch(err){ console.error('❌ applyGroupPricing error', err); }
  };
  const removeStaged=(id:string)=> { const next = customStaged.filter(r=> r.id!==id); setCustomStaged(next); computeConflicts(next); };
  const editStaged=(id:string)=> {
    const r = customStaged.find(x=> x.id===id); if(!r) return;
    setEditingRuleId(id);
    setCustomDays([...r.days]); 
    setCustomHours([...r.hours]); 
    setCustomAction(r.action); 
    setCustomPrice(r.price? String(r.price):''); 
    setCustomPriceHalf((r as any).priceHalf? String((r as any).priceHalf):'');
    setCustomPriceFull((r as any).priceFull? String((r as any).priceFull):'');
    setCustomExclusions(r.exclusions.join(',')); 
    setStartDate(r.date_start); 
    setEndDate(r.date_end);
  };
  const cancelEdit=()=> {
    setEditingRuleId(undefined);
    setCustomHours([]); 
    setCustomAction(undefined); 
    setCustomPrice('');
    setCustomPriceHalf('');
    setCustomPriceFull('');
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
          await SlotsService.deleteRule(editingRuleId);
          setExistingRules(prev=> prev.filter(r=> r._id!==editingRuleId));
        }
      } catch(e){ /* ignore delete error */ }
    }
    if(stagedHas) setCustomStaged(prev=> prev.filter(r=> r.id!==editingRuleId));
    setEditingRuleId(undefined);
    setCustomHours([]); 
    setCustomAction(undefined); 
    setCustomPrice('');
    setCustomPriceHalf('');
    setCustomPriceFull('');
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
            setCustomPriceHalf('');
            setCustomPriceFull('');
            setCustomBasePrice('');
            setCustomBasePriceHalf('');
            setCustomBasePriceFull('');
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
                  await Promise.all(existingRules.map(er=> SlotsService.deleteRule(er._id).catch(()=> null)));
                }
              } catch(e){} finally {
                setExistingRules([]);
                setCustomStaged([]);
                setEditingRuleId(undefined);
                setCustomHours([]);
                setCustomAction(undefined);
                setCustomPrice('');
                setCustomPriceHalf('');
                setCustomPriceFull('');
                setCustomBasePrice('');
                setCustomBasePriceHalf('');
                setCustomBasePriceFull('');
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
          await Promise.all(selectedExisting.map(id=> SlotsService.deleteRule(id).catch(err=> { console.warn('bulk delete fail', id, err?.response?.status); return null; })));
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
          try { await SlotsService.deleteRule(id); } catch(e){ console.warn('single delete fail', id); }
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
  const resetCustomRules = async ()=> {
    const perform = async ()=> {
      // Backup existing rules to allow undo
      const backup = existingRules.map((r:any)=> ({ ...r }));
      try {
        const token = await AsyncStorage.getItem('authToken');
        if(token){
          const ids = existingRules.map((r:any)=> r._id).filter(Boolean);
          await Promise.all(ids.map((id:string)=> SlotsService.deleteRule(id).catch(err=> { console.warn('reset delete fail', id, err?.response?.status); return null; })));
        }
      } catch(e){ console.warn('reset custom rules error', e); }
      finally {
        // Clear UI and set backup for undo window
        setExistingRules([]);
        setCustomStaged([]);
        if(editingRuleId) cancelEdit();
        setLockOverride(true);
        setDeletedBackup(backup.length? backup : null);
        // show toast with undo hint
        toast?.show?.(`Deleted ${backup.length} rule(s). Undo available for 5s`, { kind: 'warning', duration: 5000 });
        // start 5s timer to drop backup
        if(undoTimerRef.current) { clearTimeout(undoTimerRef.current); undoTimerRef.current = null; }
        undoTimerRef.current = setTimeout(()=> { setDeletedBackup(null); undoTimerRef.current = null; }, 5000);
      }
    };
    if(Platform.OS==='web'){ await perform(); return; }
    Alert.alert('Reset Custom Rules','Delete all custom rules for this range and clear staged rules?',[
      { text:'Cancel', style:'cancel' },
      { text:'Reset', style:'destructive', onPress: perform }
    ]);
  };

  const undoResetCustom = async ()=> {
    if(!deletedBackup || deletedBackup.length===0) return;
    // cancel timer
    if(undoTimerRef.current){ clearTimeout(undoTimerRef.current); undoTimerRef.current = null; }
    const toCreate = deletedBackup.map((r:any)=> ({
      action: r.action,
      price: r.price,
      priceHalf: (r as any).priceHalf,
      priceFull: (r as any).priceFull,
      date_start: r.date_start,
      date_end: r.date_end,
      days_of_week: r.days_of_week || r.days_of_week,
      time_ranges: r.time_ranges || r.time_ranges,
      exclusions: r.exclusions || [],
      unit: r.unit,
      metadata: r.metadata || {} // Preserve metadata on undo
    }));
    try {
      const resp = await SlotsService.createRules(toCreate as any);
      if(resp.data?.rules && Array.isArray(resp.data.rules)){
        setExistingRules(resp.data.rules);
        toast?.show?.('Restore successful', { kind: 'success' });
      } else {
        // fallback: restore local backup
        setExistingRules(deletedBackup);
        toast?.show?.('Restore applied locally', { kind: 'success' });
      }
    } catch(e){
      console.warn('undo restore failed', e);
      setExistingRules(deletedBackup);
      toast?.show?.('Restore failed - see console', { kind: 'error' });
    } finally {
      setDeletedBackup(null);
    }
  };
  // moved: maskFromDays, timeOverlap to utils/slots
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

  // Rebuild Week baseline view from existing saved rules (PRICE overrides CLOSE), then overlay staged visuals
  useEffect(()=> {
    if(mode!=='week') return;
    console.log('🔄 WEEK REBUILD - Starting');
    console.log('  selectedSports:', selectedSports);
    console.log('  selectedUnitIds:', selectedUnitIds);
    console.log('  existingRules count:', existingRules.length);
    
    const base:TodaySlot[] = Array.from({length:HALF_SEGMENTS},(_,i)=> ({idx:i,status:'open'}));
    
    // If All Sports selected OR multiple sports selected, show clean timeline (no existing rules or hourStates)
    if(selectedSports.length === 0 || selectedSports.length > 1) {
      console.log('  ⚠️ All Sports or multiple sports selected - showing clean timeline (no overlay)');
      setWeekSlots(base.map(s=> ({...s})));
      return;
    }
    
    if(isValidISODate(startDate)){
      const s = new Date(startDate);
      const e = new Date(computedWeekEnd);
      console.log('  📅 Week range being checked:', s.toISOString(), 'to', e.toISOString());
      
      // Compute sport-filtered unit IDs inline
      let filteredUnitIds = selectedUnitIds;
      if(layoutEnabled && selectedUnitIds.length && selectedSports.length > 0) {
        console.log('  🎯 Filtering units by sport:', selectedSports);
        filteredUnitIds = selectedUnitIds.filter(unitId => {
          const unit = layoutUnits.find(u => u._id === unitId);
          if(!unit) return false;
          const unitSport = (unit.sportId?.name || unit.metadata?.sport || 'football').toLowerCase();
          const normalizedUnitSport = sportKey(unitSport);
          console.log('    Unit:', unit.name, 'Sport:', unitSport, 'Normalized:', normalizedUnitSport, 'Match:', selectedSports.includes(normalizedUnitSport));
          // Check if this unit's sport is in the selected sports array
          return selectedSports.includes(normalizedUnitSport);
        });
        console.log('  ✅ Filtered unit IDs:', filteredUnitIds);
      } else {
        console.log('  ℹ️ No sport filtering (selectedSports empty or layout disabled)');
      }
      
      // Expand selected units into atomic unit set (for bundle selection) - SPORT FILTERED
      const atomicSet = new Set<string>();
      if(layoutEnabled && filteredUnitIds.length){
        filteredUnitIds.forEach(id=> {
          const u = layoutUnits.find(x=> x._id===id);
          if(!u) return;
          if(u.kind==='UNIT') atomicSet.add(id);
          else if(u.kind==='BUNDLE') (u.childUnits||[]).forEach((cid:any)=> atomicSet.add(String(cid)));
        });
      }
      console.log('  🎯 Atomic unit set:', Array.from(atomicSet));
      
      const includeRule=(r:any)=> {
        console.log('    🔍 Checking rule:', r._id, 'Action:', r.action, 'Mode:', r.mode, 'Unit:', r.unit, 'Start:', r.date_start, 'End:', r.date_end);
        // 🔧 FIX: Only include rules with mode='week' - ignore 'today' and 'custom' rules
        if(r.mode && r.mode !== 'week') {
          console.log('      ❌ Mode is not week:', r.mode);
          return false;
        }
        const ruleStart = new Date(r.date_start);
        const ruleEnd = new Date(r.date_end);
        if(ruleStart > e || ruleEnd < s) {
          console.log('      ❌ Date out of range. Rule:', ruleStart.toISOString(), '-', ruleEnd.toISOString(), 'Week:', s.toISOString(), '-', e.toISOString());
          return false;
        }
        if(!(r.action==='CLOSE' || r.action==='PRICE')) {
          console.log('      ❌ Action not CLOSE or PRICE');
          return false;
        }
        if(!layoutEnabled || filteredUnitIds.length===0) {
          console.log('      ✅ Accepting (layout disabled or no filtered units)');
          return true;
        }
        if(!r.unit) {
          console.log('      ✅ Accepting (global rule)');
          return true;
        }
        const unit = layoutUnits.find(x=> x._id===r.unit);
        if(!unit) {
          console.log('      ❌ Unit not found in layoutUnits');
          return false;
        }
        if(unit.kind==='UNIT') {
          const has = atomicSet.has(r.unit);
          console.log('      Unit is UNIT, checking atomicSet:', has);
          return has;
        }
        // If rule is saved against a BUNDLE, include if any of its children are selected
        const childIds: string[] = (unit.childUnits||[]).map((c:any)=> String(c));
        const hasSome = childIds.some(cid=> atomicSet.has(cid));
        console.log('      Unit is BUNDLE, checking children:', hasSome);
        return hasSome;
      };
      const relevant = existingRules.filter(includeRule);
      console.log('  📋 Relevant rules:', relevant.length);
      relevant.forEach(r => {
        console.log('    Rule:', r.action, 'Unit:', r.unit, 'Price:', r.price, 'Time ranges:', r.time_ranges?.length || 0);
      });
      const toHalfIdx=(H:number,M:number)=> H*2 + (M>=30?1:0);
      relevant.forEach(r=> {
        const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
        ranges.forEach((tr:any)=> {
          // FIX: Convert UTC times to IST for correct display
          const istStart = convertUTCTimeToIST(tr.start);
          const istEnd = convertUTCTimeToIST(tr.end);
          const [sh,sm]=istStart.split(':').map(Number); const [eh,em]=istEnd.split(':').map(Number);
          const sIdx = toHalfIdx(sh,sm); let eIdx = toHalfIdx(eh, em>0? em:0);
          // Handle midnight boundary - if end is 00:00, treat as 24:00 (end of day)
          if (istEnd === '00:00') eIdx = HALF_SEGMENTS;
          // Handle wrap-around: if istStart === istEnd after conversion, it's a full day
          if (istStart === istEnd && sIdx === eIdx) eIdx = HALF_SEGMENTS;
          for(let i=sIdx;i<eIdx && i<HALF_SEGMENTS;i++){
            const slot = base[i]; if(!slot) continue;
            if(r.action==='PRICE'){ slot.status='priced'; slot.price=r.price; }
            else if(r.action==='CLOSE' && slot.status!=='priced'){ slot.status='closed'; delete slot.price; }
          }
        });
      });
    }
    // Overlay active range hourStates (the actual staged changes)
    const activeRangeData = weekRanges.find(r => r.id === activeRangeId);
    const hourStates = activeRangeData?.hourStates || {};
    const currentSport = selectedSports.length === 1 ? selectedSports[0] : null;
    console.log('  🎨 Overlaying active range hourStates. Keys:', Object.keys(hourStates).length, 'Current sport:', currentSport);
    Object.entries(hourStates).forEach(([hourStr, state]) => {
      const hour = parseInt(hourStr);
      const slot = base[hour];
      if (!slot) return;
      console.log('    🔍 Hour', hour, 'state.sport:', state.sport, 'currentSport:', currentSport);
      // Only apply hourState if it matches current sport or has no sport
      if (state.sport && currentSport && state.sport !== currentSport) {
        console.log('    ⏭️ Skipping hour', hour, '- belongs to sport:', state.sport, '(viewing:', currentSport, ')');
        return;
      }
      console.log('    ✅ Applying hour', hour);
      slot.pending = true;
      if (state.close) {
        slot.status = 'closed';
        slot.pendingAction = 'CLOSE';
        delete slot.price;
        delete slot.pendingPrice;
      } else if (state.prices && state.prices['60']) {
        const price = parseFloat(state.prices['60']);
        slot.status = 'priced';
        slot.price = price;
        slot.pendingPrice = price;
        slot.pendingAction = 'PRICE';
      }
    });
    setWeekSlots(base);
  }, [mode, startDate, computedWeekEnd, existingRules, layoutEnabled, selectedUnitIds.join(','), layoutUnits, selectedSports, sportKey, weekRanges, activeRangeId]);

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
  setWeekRanges(prev=> [...prev,{ id, startDate:start, endDate:endStr, hourStates:{}, lockedSports:[] }]);
        setActiveRangeId(id);
        // reset hour management UI
        setHourEditMode(undefined); setPendingHours([]); setCommitMessage('');
        return;
      }
      const re = new Date(r.endDate); cursor = new Date(re.getTime()+86400000);
    }
    if(cursor <= weekEnd){
      const id='wr'+(weekRanges.length+1);
  setWeekRanges(prev=> [...prev,{ id, startDate:cursor.toISOString().slice(0,10), endDate: weekEnd.toISOString().slice(0,10), hourStates:{}, lockedSports:[] }]);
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

  // Rebuild weekSlots: Load from DB for locked sports, from hourStates for editing
  useEffect(()=> {
    if(mode !== 'week' || !activeRange) return;
    
    // If All Sports selected OR multiple sports selected, build multi-sport timeline
    if(selectedSports.length === 0 || selectedSports.length > 1) {
      console.log('  ⚠️ All Sports or multiple sports - building multi-sport week timeline');
      const base: TodaySlot[] = Array.from({length: HALF_SEGMENTS}, (_, i) => ({ idx: i, status: 'open', multiSportData: {} }));

      // Group rules by sport similar to Today view
      const toHalfIdx = (H: number, M: number) => H * 2 + (M >= 30 ? 1 : 0);
      // Consider all existing rules that overlap the week range
      const wStart = new Date(activeRange.startDate);
      const wEnd = new Date(activeRange.endDate);
      const applicable = existingRules.filter((r:any)=> {
        const rs = new Date(r.date_start); const re = new Date(r.date_end);
        if(re < wStart || rs > wEnd) return false;
        // Exclusions handling skipped for week summary
        return true;
      });

      applicable.forEach((r:any)=> {
        let sportName = 'turf';
        if(r.unit) {
          const unit = layoutUnits.find((u:any)=> u._id===r.unit);
          if(unit) sportName = (unit.sportId?.name || unit.metadata?.sport || 'turf').toString().toLowerCase();
        }
        const ranges = (r.time_ranges && r.time_ranges.length)? r.time_ranges : [{start:'00:00', end:'24:00'}];
        ranges.forEach((tr:any)=> {
          // FIX: Convert UTC times to IST for correct display
          const istStart = convertUTCTimeToIST(tr.start);
          const istEnd = convertUTCTimeToIST(tr.end);
          const [sh,sm]=istStart.split(':').map(Number);
          const [eh,em]=istEnd.split(':').map(Number);
          const sIdx = toHalfIdx(sh, sm);
          let eIdx = toHalfIdx(eh, em>0?em:0);
          // Handle midnight boundary - if end is 00:00, treat as 24:00 (end of day)
          if (istEnd === '00:00') eIdx = HALF_SEGMENTS;
          // Handle wrap-around: if istStart === istEnd after conversion, it's a full day
          if (istStart === istEnd && sIdx === eIdx) eIdx = HALF_SEGMENTS;
          for(let i=sIdx;i<eIdx && i<HALF_SEGMENTS;i++){
            if(!base[i].multiSportData) base[i].multiSportData = {};
            if(!base[i].multiSportData![sportName]) base[i].multiSportData![sportName] = { status: 'open' } as any;
            if(r.action==='CLOSE') base[i].multiSportData![sportName].status='closed';
            else if(r.action==='PRICE' && base[i].multiSportData![sportName].status!=='closed') { base[i].multiSportData![sportName].status='priced'; base[i].multiSportData![sportName].price = r.price; }
          }
        });
      });

      setWeekSlots(base);
      return;
    }
    
    const currentSport = selectedSports[0];
    // Use the memoized isCurrentSportLocked instead of checking activeRange directly
    const isLocked = isCurrentSportLocked;
    
    console.log('🔄 useEffect weekSlots rebuild triggered');
    console.log('  Current sport:', currentSport);
    console.log('  Is locked:', isLocked);
    console.log('  ActiveRange lockedSports:', activeRange?.lockedSports);
    console.log('  ExistingRules count:', existingRules.length);
    
    const base: TodaySlot[] = Array.from({length: HALF_SEGMENTS}, (_, i) => ({ idx: i, status: 'open' }));
    
    if (isLocked) {
      console.log('  📚 Loading from DATABASE (sport is locked)');
      // Load from database for locked sports
      const currentSportKey = sportKey(currentSport);
      let filteredUnitIds: string[] = [];
      
      if (layoutEnabled && layoutUnits.length > 0) {
        // Filter selected units by current sport
        filteredUnitIds = selectedUnitIds.filter(unitId => {
          const unit = layoutUnits.find((u: any) => u._id === unitId);
          if (!unit) return false;
          const unitSport = unit.sportId?.name || unit.metadata?.sport || 'football';
          const unitSportKey = sportKey(unitSport.toLowerCase());
          return unitSportKey === currentSportKey;
        });
      } else {
        filteredUnitIds = selectedUnitIds;
      }
      
      console.log('  Filtered unit IDs:', filteredUnitIds);
      
      // Filter rules by date range and sport
      const filteredRules = existingRules.filter((r: any) => {
        const rStart = new Date(r.date_start);
        const rEnd = new Date(r.date_end);
        const wStart = new Date(activeRange.startDate);
        const wEnd = new Date(activeRange.endDate);
        const overlap = rStart <= wEnd && rEnd >= wStart;
        if (!overlap) {
          console.log('    ❌ Rule', r._id, 'no date overlap');
          return false;
        }
        
        // Check if rule applies to current sport's units
        if (!r.unit) {
          console.log('    ✅ Rule', r._id, 'is global');
          return true; // Global rule
        }
        const matches = filteredUnitIds.includes(r.unit);
        console.log('    ', matches ? '✅' : '❌', 'Rule', r._id, 'unit:', r.unit, matches ? 'matches' : 'does not match');
        return matches;
      });
      
      console.log('  📋 Filtered rules:', filteredRules.length);
      
      // Convert time_ranges to hour indices and apply rules
      const toHalfIdx = (H: number, M: number) => H * 2 + (M >= 30 ? 1 : 0);
      
      filteredRules.forEach((r: any) => {
        const ranges = (r.time_ranges && r.time_ranges.length) ? r.time_ranges : [{ start: '00:00', end: '24:00' }];
        console.log('  🎯 Applying rule', r._id, 'action:', r.action, 'price:', r.price, 'ranges:', ranges.length);
        ranges.forEach((tr: any) => {
          // FIX: Convert UTC times to IST for correct display
          const istStart = convertUTCTimeToIST(tr.start);
          const istEnd = convertUTCTimeToIST(tr.end);
          const [sh, sm] = istStart.split(':').map(Number);
          const [eh, em] = istEnd.split(':').map(Number);
          const sIdx = toHalfIdx(sh, sm);
          let eIdx = toHalfIdx(eh, em > 0 ? em : 0);
          // Handle midnight boundary - if end is 00:00, treat as 24:00 (end of day)
          if (istEnd === '00:00') eIdx = HALF_SEGMENTS;
          // Handle wrap-around: if istStart === istEnd after conversion, it's a full day
          if (istStart === istEnd && sIdx === eIdx) eIdx = HALF_SEGMENTS;
          console.log('    Range UTC:', tr.start, '-', tr.end, '→ IST:', istStart, '-', istEnd, '→ hours', sIdx, '-', eIdx);
          
          for (let i = sIdx; i < eIdx && i < HALF_SEGMENTS; i++) {
            const slot = base[i];
            if (!slot) continue;
            
            if (r.action === 'PRICE') {
              slot.status = 'priced';
              slot.price = r.price;
            } else if (r.action === 'CLOSE' && slot.status !== 'priced') {
              slot.status = 'closed';
              delete slot.price;
            }
          }
        });
      });
      console.log('  ✅ Applied', filteredRules.length, 'rules from database');
    } else {
      console.log('  📝 Loading from DATABASE first, then overlay LOCAL hourStates');
      
      // STEP 1: Load from database as baseline (so saved rules show on reload)
      const currentSportKey = sportKey(currentSport);
      let filteredUnitIds: string[] = [];
      
      if (layoutEnabled && layoutUnits.length > 0) {
        filteredUnitIds = selectedUnitIds.filter(unitId => {
          const unit = layoutUnits.find((u: any) => u._id === unitId);
          if (!unit) return false;
          const unitSport = unit.sportId?.name || unit.metadata?.sport || 'football';
          const unitSportKey = sportKey(unitSport.toLowerCase());
          return unitSportKey === currentSportKey;
        });
      } else {
        filteredUnitIds = selectedUnitIds;
      }
      
      const filteredRules = existingRules.filter((r: any) => {
        const rStart = new Date(r.date_start);
        const rEnd = new Date(r.date_end);
        const wStart = new Date(activeRange.startDate);
        const wEnd = new Date(activeRange.endDate);
        const overlap = rStart <= wEnd && rEnd >= wStart;
        if (!overlap) return false;
        if (!r.unit) return true;
        return filteredUnitIds.includes(r.unit);
      });
      
      console.log('    📋 Database rules found:', filteredRules.length);
      
      const toHalfIdx = (H: number, M: number) => H * 2 + (M >= 30 ? 1 : 0);
      filteredRules.forEach((r: any) => {
        const ranges = (r.time_ranges && r.time_ranges.length) ? r.time_ranges : [{ start: '00:00', end: '24:00' }];
        ranges.forEach((tr: any) => {
          const istStart = convertUTCTimeToIST(tr.start);
          const istEnd = convertUTCTimeToIST(tr.end);
          const [sh, sm] = istStart.split(':').map(Number);
          const [eh, em] = istEnd.split(':').map(Number);
          const sIdx = toHalfIdx(sh, sm);
          let eIdx = toHalfIdx(eh, em > 0 ? em : 0);
          // Handle midnight boundary - if end is 00:00, treat as 24:00 (end of day)
          if (istEnd === '00:00') eIdx = HALF_SEGMENTS;
          // Handle wrap-around: if istStart === istEnd after conversion, it's a full day
          if (istStart === istEnd && sIdx === eIdx) eIdx = HALF_SEGMENTS;
          
          for (let i = sIdx; i < eIdx && i < HALF_SEGMENTS; i++) {
            const slot = base[i];
            if (!slot) continue;
            if (r.action === 'PRICE') { slot.status = 'priced'; slot.price = r.price; }
            else if (r.action === 'CLOSE' && slot.status !== 'priced') { slot.status = 'closed'; delete slot.price; }
          }
        });
      });
      
    }
    
    // Always overlay hourStates for BOTH locked and unlocked paths.
    // After save, hourStates is cleared (empty) so this is a no-op → pure DB state.
    // During editing (before save), hourStates holds pending changes → shows them correctly.
    Object.entries(activeRange.hourStates || {}).forEach(([hourStr, state]) => {
      const hour = parseInt(hourStr);
      if (hour < 0 || hour >= HALF_SEGMENTS) return;
      if (state.sport && state.sport !== currentSport) return;
      const slot = base[hour];
      if (!slot) return;
      if (state.close) {
        slot.status = 'closed';
        delete slot.price;
      } else if (state.prices) {
        slot.status = 'priced';
        const price60 = state.prices['60'];
        const price120 = state.prices['120'];
        if (price60) slot.price = parseFloat(price60);
        else if (price120) slot.price = parseFloat(price120);
      }
    });
    
    console.log('  📊 Final slot counts - Open:', base.filter(s => s.status === 'open').length, 'Priced:', base.filter(s => s.status === 'priced').length, 'Closed:', base.filter(s => s.status === 'closed').length);
    const pricedSlots = base.filter(s => s.status === 'priced' && s.price !== undefined);
    if (pricedSlots.length > 0) {
      console.log('  💰 Sample priced slots:', pricedSlots.slice(0, 3).map(s => ({ idx: s.idx, price: s.price })));
    }
    setWeekSlots(base);
  }, [mode, activeRange, selectedSports, existingRules, selectedUnitIds, layoutUnits, layoutEnabled, sportDisplayCounts, sportKey]);

  // Check if current sport is locked in active week range
  // FIX: Only check activeRange.lockedSports - do NOT auto-lock based on existing database rules
  // This allows users to set base price first, then apply category changes without losing staged data
  const isCurrentSportLocked = React.useMemo(() => {
    if (selectedSports.length !== 1) {
      console.log('🔒 isCurrentSportLocked = false (multiple sports or none selected)');
      return false;
    }
    
    const currentSport = selectedSports[0];
    
    // Only check activeRange - sport is locked ONLY when explicitly saved and locked
    if (activeRange && activeRange.lockedSports?.includes(currentSport)) {
      console.log('🔒 isCurrentSportLocked = true (from activeRange)');
      return true;
    }
    
    console.log('🔒 isCurrentSportLocked = false (no locks found)');
    return false;
  }, [activeRange, selectedSports]);
  
  // Unlock current sport for editing
  const unlockWeekSport = () => {
    if (!activeRange || selectedSports.length !== 1) return;
    const currentSport = selectedSports[0];
    setWeekRanges(prev => prev.map(r => 
      r.id === activeRange.id 
        ? { ...r, lockedSports: (r.lockedSports || []).filter(s => s !== currentSport) }
        : r
    ));
  };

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
    {
      const t = setTimeout(()=> { if (mountedRef.current) setCommitMessage(''); }, 3500);
      timeoutsRef.current.push(t);
    }
  };

  const cancelPending = () => setPendingHours([]);

  const updateDraftPrice = (rangeId:string, key:'draftPrice60'|'draftPrice120', value:string) => {
    setWeekRanges(prev => prev.map(r=> r.id===rangeId? { ...r, [key]: value }: r));
  };

  const clearHourStates = () => {
  if(!activeRange || activeRange.locked) return;
  setWeekRanges(prev => prev.map(r=> r.id===activeRange.id? { ...r, hourStates:{} }: r));
  };

  // Calculate selected sport types for validation and rendering
  const selectedSportTypes = React.useMemo(() => {
    if (!layoutEnabled || selectedUnitIds.length === 0) return [];
    
    // If a sport filter is active, use only that
    if (selectedSports.length > 0) {
      return selectedSports;
    }
    
    // Otherwise, detect from selected units
    const sports = new Set<string>();
    selectedUnitIds.forEach(unitId => {
      const unit = layoutUnits.find(u => u._id === unitId);
      if (unit) {
        // Prefer sportId.name (new) over metadata.sport (legacy) - normalize to lowercase
        const sport = (unit.sportId?.name || unit.metadata?.sport || 'football').toLowerCase();
        console.log('Unit sport detection:', { unitId, unitName: unit.name, sportIdName: unit.sportId?.name, metadataSport: unit.metadata?.sport, resolvedSport: sport });
        sports.add(sport);
      }
    });
    const result = Array.from(sports);
    console.log('Selected sport types:', result);
    return result;
  }, [layoutEnabled, selectedUnitIds, layoutUnits, selectedSports]);

  // Check if slot creation should be allowed (only single sport)
  const isMultipleSportsSelected = selectedSportTypes.length > 1;
  const isAllSportsSelected = selectedSports.length === 0; // When "All Sports" button clicked
  const selectedSportType = selectedSportTypes.length === 1 ? selectedSportTypes[0] : 'football';
  
  // CRITICAL: Filter selectedUnitIds to ONLY include units matching the selected sport
  // This ensures slot actions (base price, open/close, presets) only affect the selected sport
  const sportFilteredUnitIds = React.useMemo(() => {
    if (!selectedSportType || selectedSportType === 'football') {
      // For football or when no specific sport is selected, use all selected units
      return selectedUnitIds;
    }
    
    // Filter to only units of the selected sport
    return selectedUnitIds.filter(unitId => {
      const unit = layoutUnits.find(u => u._id === unitId);
      if (!unit) return false;
      const unitSport = (unit.sportId?.name || unit.metadata?.sport || 'football').toLowerCase();
      return sportKey(unitSport) === selectedSportType;
    });
  }, [selectedUnitIds, selectedSportType, layoutUnits, sportKey]);

  // Debug: Check selectedSportTypes content
  console.log('🔍 selectedSportTypes array:', selectedSportTypes);
  console.log('🔍 selectedSportTypes.length:', selectedSportTypes.length);
  console.log('🔍 selectedSportTypes[0]:', selectedSportTypes[0]);
  const derivedSport = selectedSportTypes.length === 1 ? selectedSportTypes[0] : null;
  console.log('🔍 Derived sport for hook:', derivedSport);

  const { submitting, submit } = useSlotGenerationForm({
    mode,
    dates: { startDate, endDate },
    pricing: { singleDayPricing, patternPricing },
    options: { durations, eveningCutoff, closeHours },
    layout: { layoutEnabled, selectedUnitIds: sportFilteredUnitIds, includeBundles, bundlePricingStrategy, sumMultiplier },
    weekRanges,
    custom: { customStaged },
    selectedSport: derivedSport, // Use selectedSportTypes (names) not selectedSports (IDs)
    setters: { setWeekRanges, setCustomStaged, setCustomConflicts, setCustomSuccess },
    ui: { toast, nav },
  });
  
  console.log('Final selectedSportType for rendering:', selectedSportType);
  console.log('isAllSportsSelected:', isAllSportsSelected, 'selectedSports:', selectedSports);
  console.log('isMultipleSportsSelected:', isMultipleSportsSelected, 'selectedSportTypes:', selectedSportTypes);
  console.log('Button disabled?:', (submitting || isMultipleSportsSelected || isAllSportsSelected));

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

  // ===== Conflict Detection (bundle ↔ child availability) =====
  useEffect(()=> {
    if(!layoutEnabled || !layoutUnits.length) { setConflictUnits(new Set()); return; }
    const bundles = layoutUnits.filter(u=> u.kind==='BUNDLE' && Array.isArray(u.childUnits) && u.childUnits.length);
    if(!bundles.length){ setConflictUnits(new Set()); return; }
    // Build index: key -> map(unitId -> status)
    const index = new Map<string, Map<string,string>>();
    Object.entries(slotsMap).forEach(([unitId, list])=> {
      list.forEach((s:any)=> {
        const key = s.startTime + '|' + s.endTime + '|' + (s.durationMinutes||0);
        if(!index.has(key)) index.set(key, new Map());
        index.get(key)!.set(unitId, s.status);
      });
    });
    const conflicts = new Set<string>();
    for(const b of bundles){
      const childIds: string[] = (b.childUnits||[]).map((id:any)=> id.toString());
      for(const [, map] of index.entries()){
        const bStatus: string | undefined = map.get(b._id.toString());
        const childStatuses: (string|undefined)[] = childIds.map((cid:string)=> map.get(cid));
        const anyChildBooked = childStatuses.some((st: string | undefined)=> st==='booked' || st==='reserved');
        const anyChildClosed = childStatuses.some((st: string | undefined)=> st==='closed');
        if(bStatus==='booked' || bStatus==='reserved'){
          // children blocked by bundle booking
            childIds.forEach((cid:string)=> conflicts.add(cid));
        }
        if(bStatus && anyChildBooked && (bStatus==='available' || bStatus==='closed')){
          conflicts.add(b._id.toString());
        }
        if(!bStatus && anyChildBooked){
          conflicts.add(b._id.toString());
        }
        if(bStatus==='available' && anyChildClosed){
          conflicts.add(b._id.toString());
        }
      }
    }
    setConflictUnits(conflicts);
  },[slotsMap, layoutUnits, layoutEnabled]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Create Slots</Text>
      {/* Add Other Sports (common for all modes) – moved above Mode */}
      <SportsManager
        styles={styles}
        layoutEnabled={layoutEnabled}
        layoutLoading={layoutLoading}
        sportDisplayCounts={sportDisplayCounts}
        setSportDisplayCounts={setSportDisplayCounts}
        showAddSport={showAddSport}
        setShowAddSport={(b)=> setShowAddSport(b)}
        optionalSportsAdded={optionalSportsAdded}
        includeBundles={includeBundles}
        setIncludeBundles={(b)=> setIncludeBundles(b)}
        bundlePricingStrategy={bundlePricingStrategy}
        setBundlePricingStrategy={(v)=> setBundlePricingStrategy(v)}
        sumMultiplier={sumMultiplier}
        setSumMultiplier={(v)=> setSumMultiplier(v)}
        onLoadLayoutUnits={reloadLayoutUnits}
      />
      <ModeSelector mode={mode} setMode={setMode as any} styles={styles} />

      {layoutLoading && (
        <View style={{marginTop:12, flexDirection:'row', alignItems:'center', gap:8}}>
          <ActivityIndicator size="small" color="#1976d2" />
          <Text style={{fontSize:12, color:'#555'}}>Loading layout units…</Text>
        </View>
      )}
      {!layoutLoading && (
        <View style={[styles.section,{marginTop:16}]}> 
          <Text style={styles.subTitle}>Layout Units</Text>
          <Text style={{fontSize:11, color:'#555'}}>Select which units to generate slots for.</Text>
          {/* Quick sport template application – disabled per request in week/custom */}
          {false && (
            <View style={{marginTop:10}}>
              <Text style={styles.smallLabel}>Apply Sport Template</Text>
              <View style={styles.rowWrap}>
                {['football','cricket_nets','badminton'].map(sp=> {
                  const label = sp==='football'? 'turf' : sp.replace('_',' ');
                  const active = lastTemplate===sp;
                  return (
                    <TouchableOpacity
                      key={sp}
                      disabled={applyingTemplate}
                      onPress={async ()=> {
                        if(active){
                          setLastTemplate(undefined);
                          toast.show('Template deselected (units remain)', { kind:'info' });
                          return;
                        }
                        try {
                          setApplyingTemplate(true);
                          const res = await SlotsService.layoutApplyTemplate(sp);
                          if(res.data?.pricingPreset){
                            setPatternPricing((p:any)=> ({
                              weekday:{
                                day:{ ...p.weekday.day, ...(res.data.pricingPreset.pattern?.weekday?.day||{}) },
                                evening:{ ...p.weekday.evening, ...(res.data.pricingPreset.pattern?.weekday?.evening||{}) }
                              },
                              weekend:{
                                day:{ ...p.weekend.day, ...(res.data.pricingPreset.pattern?.weekend?.day||{}) },
                                evening:{ ...p.weekend.evening, ...(res.data.pricingPreset.pattern?.weekend?.evening||{}) }
                              }
                            }));
                            if(res.data.pricingPreset.bundleDiscount){
                              setBundlePricingStrategy('SUM_MULTIPLIER');
                              setSumMultiplier(String(res.data.pricingPreset.bundleDiscount));
                            }
                          }
                          setLastTemplate(sp);
                          toast.show(res.data?.alreadyApplied? 'Template already applied earlier – pricing refreshed':'Template applied', { kind: res.data?.alreadyApplied? 'info':'success' });
                          try {
                            const unitsRes = await SlotsService.listUnits();
                            if(Array.isArray(unitsRes.data?.units)){
                              setLayoutUnits(unitsRes.data.units);
                              const atomic = unitsRes.data.units.filter((u:any)=> u.kind==='UNIT').map((u:any)=> u._id);
                              setSelectedUnitIds(atomic);
                            }
                          } catch{/* ignore */}
                        } catch(e:any){
                          Alert.alert('Template', e.response?.data?.error || e.message);
                        } finally { setApplyingTemplate(false); }
                      }}
                      style={([styles.modeBtnSmall, active && styles.modeBtnSmallActive, applyingTemplate && {opacity:0.5}]).filter(Boolean)}
                    >
                      <Text style={styles.modeBtnSmallText}>{applyingTemplate && active? '...': label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {!!lastTemplate && <Text style={{fontSize:10, color:'#1976d2', marginTop:6}}>Applied {(lastTemplate||'').replace('_',' ')} template. Review pricing below.</Text>}
            </View>
          )}
          {/* Dynamic Football Split / Merge Toggle */}
          <View style={{marginTop:10}}>
            <Text style={styles.smallLabel}>Turf (Football) Layout</Text>
            <View style={styles.rowWrap}>
              <TouchableOpacity onPress={toggleFootballSplit} style={([styles.modeBtnSmall, footballSplitActive && styles.modeBtnSmallActive]).filter(Boolean)}>
                <Text style={styles.modeBtnSmallText}>{footballSplitActive? 'Remove 2nd Turf' : 'Add 2nd Turf'}</Text>
              </TouchableOpacity>
              {footballSplitActive && (
                <Text style={{fontSize:10, color:'#1976d2', marginLeft:6, alignSelf:'center'}}>Halves + Full bundle active</Text>
              )}
            </View>
          </View>

          {/* Individual Sport Units Selection */}
          {optionalSportsAdded.length > 0 && (
            <View style={{marginTop:10}}>
              <Text style={styles.smallLabel}>Layout Units</Text>
              <View style={styles.rowWrap}>
                {optionalSportsAdded.map(sportKey => {
                  const count = sportDisplayCounts[sportKey] || 0;
                  const sportLabel = sportKey === 'cricket_nets' ? 'Net' : sportKey === 'badminton' ? 'Court' : sportKey === 'swimming' ? 'Pool' : 'Unit';
                  
                  return Array.from({ length: count }, (_, idx) => {
                    const unitName = `${sportLabel} ${idx + 1}`;
                    const isSelected = selectedUnitIds.includes(`virtual-${sportKey}-${idx + 1}`);
                    
                    return (
                      <TouchableOpacity
                        key={`${sportKey}-${idx}`}
                        onPress={() => {
                          const virtualId = `virtual-${sportKey}-${idx + 1}`;
                          if (isSelected) {
                            setSelectedUnitIds(prev => prev.filter(id => id !== virtualId));
                          } else {
                            setSelectedUnitIds(prev => [...prev, virtualId]);
                          }
                        }}
                        style={[
                          styles.modeBtnSmall,
                          isSelected && styles.modeBtnSmallActive
                        ]}
                      >
                        <Text style={styles.modeBtnSmallText}>{unitName}</Text>
                      </TouchableOpacity>
                    );
                  });
                })}
              </View>
            </View>
          )}

          <View style={[styles.rowWrap,{marginTop:10}]}> 
            <TouchableOpacity style={([styles.modeBtnSmall, allAtomicSelected && styles.modeBtnSmallActive]).filter(Boolean)} onPress={()=> selectAllKind('UNIT')}><Text style={styles.modeBtnSmallText}>{allAtomicSelected? 'Unselect':'All Units'}</Text></TouchableOpacity>
            {layoutUnits.some(u=> u.kind==='BUNDLE') && (
              <TouchableOpacity style={([styles.modeBtnSmall, allBundleSelected && styles.modeBtnSmallActive]).filter(Boolean)} onPress={()=> selectAllKind('BUNDLE')}><Text style={styles.modeBtnSmallText}>{allBundleSelected? 'Unselect':'All Bundles'}</Text></TouchableOpacity>
            )}
            <TouchableOpacity style={styles.modeBtnSmall} onPress={()=> setSelectedUnitIds([])}><Text style={styles.modeBtnSmallText}>Clear</Text></TouchableOpacity>
          </View>
          {/* Sport filter chips (restricted to added sports) */}
          <UnitsFilterChips
            styles={styles}
            distinctSports={distinctSports}
            selectedSports={selectedSports}
            setSelectedSports={setSelectedSports}
          />
          <UnitsGrid
            styles={styles}
            layoutUnits={layoutUnits}
            selectedUnitIds={selectedUnitIds}
            sportDisplayCounts={sportDisplayCounts}
            footballSplitActive={footballSplitActive}
            sportKey={sportKey}
            selectedSports={selectedSports}
            toggleSelectUnit={toggleSelectUnit}
          />
          <View style={{marginTop:14}}>
            {false && (
              <>
                <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
                  <Text style={{fontSize:13, fontWeight:'600'}}>Include Bundles</Text>
                  <Switch value={includeBundles} onValueChange={setIncludeBundles} />
                </View>
                {includeBundles && (
                  <View style={{marginTop:10}}>
                    <Text style={styles.smallLabel}>Bundle Pricing Strategy</Text>
                    <View style={styles.rowWrap}>
                      {['EXPLICIT','SUM','SUM_MULTIPLIER'].map(ps=> (
                        <TouchableOpacity key={ps} onPress={()=> setBundlePricingStrategy(ps as any)} style={([styles.modeBtnSmall, bundlePricingStrategy===ps && styles.modeBtnSmallActive]).filter(Boolean)}>
                          <Text style={styles.modeBtnSmallText}>{ps.replace('_',' ')}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {bundlePricingStrategy==='SUM_MULTIPLIER' && (
                      <View style={{flexDirection:'row', alignItems:'center', marginTop:8, gap:8}}>
                        <Text style={{fontSize:12, fontWeight:'600'}}>Multiplier</Text>
                        <TextInput style={[styles.input,{flex:0, width:100, marginTop:0}]} value={sumMultiplier} onChangeText={setSumMultiplier} keyboardType='numeric' placeholder='e.g. 0.9' />
                      </View>
                    )}
                  </View>
                )}
              </>
            )}
            <Text style={{marginTop:10, fontSize:11, color:'#555'}}>
              {selectedUnitIds.length} unit(s) selected.
              {selectedSports.length>0 && ` Filtering by ${selectedSports.join(', ')}.`}
            </Text>
          </View>
        </View>
      )}

      <View style={[styles.section,{backgroundColor:'#0f2234', borderColor:'#18364f', marginTop:16}]}> 
        <Text style={[styles.subTitle,{color:'#fff'}]}>Stadium View</Text>
          {mode==='week' && (
            <View style={{marginTop:8}}>
              {/* Show "Use Different Week" option when date was auto-restored */}
              {weekDateRestored && startDate && (
                <View style={{flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginBottom:8, backgroundColor:'#1a3a52', padding:10, borderRadius:8}}>
                  <Text style={{color:'#90caf9', fontSize:12}}>📅 Restored: {new Date(startDate).toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric', year:'numeric'})}</Text>
                  <TouchableOpacity onPress={clearWeekDate} style={{backgroundColor:'#37474f', paddingHorizontal:10, paddingVertical:4, borderRadius:6}}>
                    <Text style={{color:'#ef9a9a', fontSize:11, fontWeight:'600'}}>Use Different Week</Text>
                  </TouchableOpacity>
                </View>
              )}
              <WeekRangesManager
                styles={styles}
                parsedStart={parsedStart}
                startDate={startDate}
                computedWeekEnd={computedWeekEnd}
                startDayName={startDayName}
                endDayName={endDayName}
                setStartDate={handleStartDateChange}
                showManage={showManage}
                setShowManage={setShowManage as any}
                weekRanges={weekRanges}
                activeRangeId={activeRangeId}
                addWeekRange={addWeekRange}
                removeWeekRange={removeWeekRange}
                setActiveRangeId={setActiveRangeId as any}
                updateWeekRange={updateWeekRange}
                weekDates={weekDates}
                selectDayChip={selectDayChip}
                theme="stadium"
              />
              {/* Week editor (reusing Today panel UI) */}
              <View style={{marginTop:8, backgroundColor:'#0f2234', borderRadius:18, padding:14, borderWidth:1, borderColor:'#1d3c56'}}>
                {/* Week: Save Changes Button */}
                <View style={{marginBottom:12}}>
                  <TouchableOpacity
                    style={{
                      backgroundColor: weekStaged.length > 0 ? '#1976d2' : '#2c3e50',
                      paddingVertical: 16,
                      paddingHorizontal: 24,
                      borderRadius: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: weekStaged.length > 0 ? 1 : 0.5,
                      borderWidth: 2,
                      borderColor: weekStaged.length > 0 ? '#2196f3' : '#34495e'
                    }}
                    disabled={weekStaged.length === 0}
                    onPress={async () => {
                      console.log('🚀 Week Save & Apply Changes clicked! weekStaged.length:', weekStaged.length);
                      await saveWeekChanges();
                    }}
                  >
                    <Text style={{
                      color: '#ffffff',
                      fontSize: 18,
                      fontWeight: '700',
                      marginRight: weekStaged.length > 0 ? 8 : 0
                    }}>
                      {weekStaged.length > 0 ? 'Save & Apply Changes' : 'No Changes to Save'}
                    </Text>
                    {weekStaged.length > 0 && (
                      <View style={{
                        backgroundColor: '#ff9800',
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 12,
                        minWidth: 28,
                        alignItems: 'center'
                      }}>
                        <Text style={{color: '#fff', fontSize: 14, fontWeight: '700'}}>
                          {weekStaged.length}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                  {weekStaged.length > 0 && (
                    <Text style={{color: '#90a4ae', fontSize: 12, marginTop: 8, textAlign: 'center'}}>
                      This will save your changes to the database and update all affected slots
                    </Text>
                  )}
                </View>
                <View style={{flexDirection:'row', alignItems:'center', justifyContent:'flex-end', marginBottom:6}}>
                  <Text style={{color:'#bcd3e6', fontSize:11, marginRight:8}}>Confirm changes</Text>
                  <Switch
                    value={confirmWeekChanges}
                    onValueChange={async (v)=>{ setConfirmWeekChanges(v); try { const key = `suppressConfirmWeek:${startDate||'__'}`; if(v) await AsyncStorage.removeItem(key); else await AsyncStorage.setItem(key,'1'); } catch{} }}
                  />
                </View>
                <TodaySlotsPanel
                  styles={styles}
                  titleText="Week"
                  datePillText={parsedStart? `${new Date(startDate).toLocaleDateString(undefined,{weekday:'short', month:'short', day:'numeric'})} → ${new Date(computedWeekEnd).toLocaleDateString(undefined,{weekday:'short', month:'short', day:'numeric'})}` : 'Set Start Date'}
                  todaySlots={weekSlots}
                  todaySelected={weekSelected}
                  todayEditorMode={weekEditorMode}
                  todayPriceInput={weekPriceInput}
                  todayBasePrice={weekBasePrice}
                  splitActive={footballSplitActive}
                  halfBasePrice={halfBasePrice}
                  fullBasePrice={fullBasePrice}
                  todayPriceHalfInput={weekPriceHalfInput}
                  todayPriceFullInput={weekPriceFullInput}
                  stagedToday={weekStaged}
                  editingTodayId={weekEditingId}
                  appliedToday={[]}
                  showTodayEditor={weekSelected.length>0}
                  setShowTodayEditor={(_b: boolean)=> { /* reuse implicit behaviour: no-op */ }}
                  setTodayEditorMode={setWeekEditorMode as any}
                  setTodayPriceInput={setWeekPriceInput}
                  setTodayBasePrice={setWeekBasePrice}
                  setHalfBasePrice={setHalfBasePrice}
                  setFullBasePrice={setFullBasePrice}
                  setTodayPriceHalfInput={setWeekPriceHalfInput}
                  setTodayPriceFullInput={setWeekPriceFullInput}
                  quickCloseAll={quickCloseAllWeek}
                  quickOpenAll={quickOpenAllWeek}
                  quickSetBasePrice={quickSetBasePriceWeek}
                  selectBlock={weekSelectBlock}
                  selectEveningFull={weekSelectEveningFull}
                  toggleTodayHour={weekToggleHour}
                  clearTodaySelection={weekClearSelection}
                  addStagedToday={addStagedWeek}
                  editStagedToday={editStagedWeek}
                  removeStagedToday={removeStagedWeek}
                  undoLastToday={undoLastWeek}
                  saveTodayChanges={saveWeekChanges}
                  deleteAllToday={deleteAllWeekRules}
                  resetLabel={'Reset Week'}
                  contiguousGroups={contiguousGroups}
                  idxToLabel={idxToLabel}
                  splitOverrides={splitPriceOverrides}
                  theme="stadium"
                  sportType={selectedSportType}
                  isLocked={isCurrentSportLocked}
                  onUnlock={unlockWeekSport}
                  slotsMap={slotsMap}
                  layoutUnits={layoutUnits}
                  isAllSportsMode={selectedSports.length === 0 || selectedSports.length > 1}
                  // enable week-mode per-sport edits
                  isWeekMode={true}
                  addStagedPerSport={addStagedPerSport}
                />
                
              </View>
            </View>
          )}
          {mode==='today' && (
            <View style={{marginTop:8, backgroundColor:'#0f2234', borderRadius:18, padding:14, borderWidth:1, borderColor:'#1d3c56'}}>
              {/* Debug: Log stagedToday state */}
              {(() => {
                console.log('🔍 RENDER - stagedToday.length:', stagedToday.length);
                console.log('🔍 RENDER - stagedToday items:', stagedToday.map(s => ({ id: s.id, action: s.action, price: s.price })));
                return null;
              })()}
              {/* Today: Save Changes Button */}
              <View style={{marginBottom:12}}>
                <TouchableOpacity
                  style={{
                    backgroundColor: stagedToday.length > 0 ? '#1976d2' : '#2c3e50',
                    paddingVertical: 16,
                    paddingHorizontal: 24,
                    borderRadius: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: stagedToday.length > 0 ? 1 : 0.5,
                    borderWidth: 2,
                    borderColor: stagedToday.length > 0 ? '#2196f3' : '#34495e'
                  }}
                  disabled={stagedToday.length === 0}
                  onPress={async () => {
                    console.log('🚀 Save & Apply Changes clicked! stagedToday.length:', stagedToday.length);
                    // Call the actual save function
                    await saveTodayChanges();
                  }}
                >
                  <Text style={{
                    color: '#ffffff',
                    fontSize: 18,
                    fontWeight: '700',
                    marginRight: stagedToday.length > 0 ? 8 : 0
                  }}>
                    {stagedToday.length > 0 ? 'Save & Apply Changes' : 'No Changes to Save'}
                  </Text>
                  {stagedToday.length > 0 && (
                    <View style={{
                      backgroundColor: '#ff9800',
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 12,
                      minWidth: 28,
                      alignItems: 'center'
                    }}>
                      <Text style={{color: '#fff', fontSize: 14, fontWeight: '700'}}>
                        {stagedToday.length}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
                {stagedToday.length > 0 && (
                  <Text style={{color: '#90a4ae', fontSize: 12, marginTop: 8, textAlign: 'center'}}>
                    This will save your changes to the database and update all affected slots
                  </Text>
                )}
              </View>
              <TodaySlotsPanel
                styles={styles}
                todaySlots={todaySlots}
                todaySelected={todaySelected}
                todayEditorMode={todayEditorMode}
                todayPriceInput={todayPriceInput}
                todayBasePrice={todayBasePrice}
                splitActive={footballSplitActive}
                halfBasePrice={halfBasePrice}
                fullBasePrice={fullBasePrice}
                todayPriceHalfInput={todayPriceHalfInput}
                todayPriceFullInput={todayPriceFullInput}
                stagedToday={stagedToday}
                editingTodayId={editingTodayId}
                appliedToday={appliedToday}
                showTodayEditor={showTodayEditor}
                setShowTodayEditor={setShowTodayEditor}
                setTodayEditorMode={setTodayEditorMode}
                setTodayPriceInput={setTodayPriceInput}
                setTodayBasePrice={setTodayBasePrice}
                quickSetBasePriceValue={(v: string)=> { setTodayBasePrice(v); const t = setTimeout(()=> { if (mountedRef.current) quickSetBasePrice(); }, 0); timeoutsRef.current.push(t); }}
                setHalfBasePrice={setHalfBasePrice}
                setFullBasePrice={setFullBasePrice}
                setTodayPriceHalfInput={setTodayPriceHalfInput}
                setTodayPriceFullInput={setTodayPriceFullInput}
                quickCloseAll={quickCloseAll}
                quickOpenAll={quickOpenAll}
                quickSetBasePrice={quickSetBasePrice}
                applyCategoryPricing={applyCategoryPricing}
                categoryPricing={categoryPricing}
                selectBlock={selectBlock}
                selectEveningFull={selectEveningFull}
                toggleTodayHour={toggleTodayHour}
                clearTodaySelection={clearTodaySelection}
                addStagedToday={addStagedToday}
                editStagedToday={editStagedToday}
                removeStagedToday={removeStagedToday}
                editAppliedToday={editAppliedToday}
                deleteAppliedToday={deleteAppliedToday}
                deleteAllToday={deleteAllTodayRules}
                undoLastToday={undoLastToday}
                saveTodayChanges={saveTodayChanges}
                contiguousGroups={contiguousGroups}
                idxToLabel={idxToLabel}
                splitOverrides={splitPriceOverrides}
                theme="stadium"
                sportType={selectedSportType}
                isAllSportsMode={selectedSports.length === 0 || selectedSports.length > 1}
                availableSports={Object.keys(sportDisplayCounts)}
                slotsMap={slotsMap}
                layoutUnits={layoutUnits}
              />
            </View>
          )}
      {multiSportGridMode ? (
            <View>
              <View style={{flexDirection:'row', flexWrap:'wrap', gap:12, marginTop:12}}>
                {(showAllSports ? activeSports : activeSports.slice(0, 3)).map(sp=> {
                  const label = sp==='football'? 'Turf' : sp==='cricket_nets'? 'Cricket Nets' : sp==='badminton'? 'Badminton Courts' : sp==='swimming'? 'Swimming Pool' : String(sp).replace('_',' ');
                  const displayCount = activeSports.length;
                  const cardWidth = displayCount === 1 ? '100%' : displayCount === 2 ? '48%' : '31%';
                  const canvasWidth = displayCount === 1 ? 520 : displayCount === 2 ? 240 : 160;
                  const canvasHeight = displayCount === 1 ? 280 : displayCount === 2 ? 140 : 100;
                  return (
                    <View key={sp as string} style={{width: cardWidth, backgroundColor:'#0d1c2b', borderRadius:12, padding:10, borderWidth:1, borderColor:'#1d3c56'}}>
                      <Text style={{color:'#fff', fontSize:12, fontWeight:'600', marginBottom:8, textAlign:'center'}}>{label}</Text>
                      <View style={{justifyContent:'center', alignItems:'center'}}>
                        <FieldCanvas
                          width={canvasWidth}
                          height={canvasHeight}
                          units={sportCanvasMap[sp as string]||[]}
                          onSelect={(id)=> { setSelectedCanvasUnit(id); if(conflictUnits.has(id)) explainConflictForUnit(id); }}
                          heatmapEnabled={showHeatmap}
                          heatmapCounts={showHeatmap? Object.fromEntries(Object.entries(slotsMap).map(([k,v])=> [k, v.length])): undefined}
                          slotsByUnit={slotsMap}
                          showTimeBlocks={showTimeBlocks}
                          conflictUnits={conflictUnits}
                          onHourPress={(unitId,h)=> {
                            let dateFor = new Date();
                            if(mode==='today') dateFor = new Date();
                            else if(isValidISODate(startDate)) dateFor = new Date(startDate);
                            const dateIso = dateFor.toISOString().slice(0,10);
                            setSlotDetail({ unitId, hour:h, date: dateIso });
                          }}
                          onHourQuickAction={(unitId,h)=> {
                            if(mode!=='custom' || !startDate || !endDate) return;
                            const newRuleHours = [h];
                            const ranges = buildRangesFromHours(newRuleHours);
                            const baseId = 'quick'+Date.now();
                            if(quickActionMode==='CLOSE'){
                              const baseRule = { id: baseId, action:'CLOSE' as const, price:undefined, date_start:startDate, date_end:endDate, days:[...customDays], hours:newRuleHours, timeRanges:ranges, exclusions:[], unit: unitId };
                              setCustomStaged(prev=> [...prev, baseRule]);
                              setFocusRuleId(baseId);
                            } else {
                              if(!quickPrice.trim()) return;
                              const priceNum = parseFloat(quickPrice);
                              const baseRule = { id: baseId, action:'PRICE' as const, price:priceNum, date_start:startDate, date_end:endDate, days:[...customDays], hours:newRuleHours, timeRanges:ranges, exclusions:[], unit: unitId };
                              setCustomStaged(prev=> [...prev, baseRule]);
                              setFocusRuleId(baseId);
                            }
                          }}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
              {activeSports.length > 3 && (
                <TouchableOpacity 
                  onPress={()=> setShowAllSports(!showAllSports)} 
                  style={{marginTop:12, alignSelf:'center', paddingHorizontal:20, paddingVertical:10, backgroundColor:'#1565c0', borderRadius:8, borderWidth:1, borderColor:'#0d47a1'}}
                >
                  <Text style={{color:'#fff', fontSize:12, fontWeight:'600'}}>
                    {showAllSports ? 'Show Less' : 'See All Sports'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <FieldCanvas
              units={canvasUnits}
              onSelect={(id)=> { setSelectedCanvasUnit(id); if(conflictUnits.has(id)) explainConflictForUnit(id); }}
              heatmapEnabled={showHeatmap}
              heatmapCounts={showHeatmap? Object.fromEntries(Object.entries(slotsMap).map(([k,v])=> [k, v.length])): undefined}
              slotsByUnit={slotsMap}
              showTimeBlocks={showTimeBlocks}
              conflictUnits={conflictUnits}
              onHourPress={(unitId,h)=> {
                let dateFor = new Date();
                if(mode==='today') dateFor = new Date();
                else if(isValidISODate(startDate)) dateFor = new Date(startDate);
                const dateIso = dateFor.toISOString().slice(0,10);
                setSlotDetail({ unitId, hour:h, date: dateIso });
              }}
              onHourQuickAction={(unitId,h)=> {
                if(mode!=='custom' || !startDate || !endDate) return;
                const newRuleHours = [h];
                const ranges = buildRangesFromHours(newRuleHours);
                const baseId = 'quick'+Date.now();
                if(quickActionMode==='CLOSE'){
                  const baseRule = { id: baseId, action:'CLOSE' as const, price:undefined, date_start:startDate, date_end:endDate, days:[...customDays], hours:newRuleHours, timeRanges:ranges, exclusions:[], unit: unitId };
                  setCustomStaged(prev=> [...prev, baseRule]);
                  setFocusRuleId(baseId);
                } else {
                  if(!quickPrice.trim()) return; // need a price
                  const priceNum = parseFloat(quickPrice);
                  const baseRule = { id: baseId, action:'PRICE' as const, price:priceNum, date_start:startDate, date_end:endDate, days:[...customDays], hours:newRuleHours, timeRanges:ranges, exclusions:[], unit: unitId };
                  setCustomStaged(prev=> [...prev, baseRule]);
                  setFocusRuleId(baseId);
                }
              }}
            />
          )}
          {slotLoading && <ActivityIndicator size="small" color="#fff" style={{marginTop:8}} />}
          <StadiumToggles
            styles={styles}
            mode={mode}
            showHeatmap={showHeatmap}
            setShowHeatmap={setShowHeatmap}
            showMultiTimeline={showMultiTimeline}
            setShowMultiTimeline={setShowMultiTimeline}
            startDate={startDate}
            endDate={endDate}
            showCalendar={showCalendar}
            setShowCalendar={setShowCalendar}
            quickActionMode={quickActionMode}
            setQuickActionMode={(v)=> setQuickActionMode(v)}
            quickPrice={quickPrice}
            setQuickPrice={(v)=> setQuickPrice(v)}
          />
          {/* Quick action buttons removed */}
          {mode==='today' && (
            <View style={{marginTop:14, marginBottom:4, gap:8}}>
              {isMultipleSportsSelected && (
                <Text style={{fontSize:11, color:'#ffc107', marginBottom:8, textAlign:'center'}}>
                  ⚠️ Select single sport only to create slots
                </Text>
              )}
              <TouchableOpacity 
                onPress={() => {
                  console.log('\n🔘 ========== GENERATE SLOTS BUTTON CLICKED ==========');
                  console.log('📋 Mode:', mode);
                  console.log('🏀 Selected sports:', selectedSports);
                  console.log('🎯 Is multiple sports selected:', isMultipleSportsSelected);
                  console.log('🎯 Is all sports selected:', isAllSportsSelected);
                  console.log('💰 Current base price:', todayBasePrice);
                  console.log('📊 Staged items count:', stagedToday?.length || 0);
                  console.log('🔒 Submitting:', submitting);
                  
                  console.log('🔘 Generate Slots button clicked!');
                  console.log('Conditions:', { isMultipleSportsSelected, isAllSportsSelected, submitting });
                  if (isMultipleSportsSelected || isAllSportsSelected) {
                    console.log('⚠️ Showing alert instead of submitting');
                    Alert.alert(
                      'Sport Selection Required', 
                      isAllSportsSelected 
                        ? 'Please select a specific sport (turf, basketball, etc.) to create slots' 
                        : 'Please select units from a single sport only'
                    );
                  } else {
                    console.log('✅ Validation passed - calling submit()...');
                    submit();
                  }
                }} 
                disabled={submitting || isMultipleSportsSelected || isAllSportsSelected} 
                style={([styles.stadiumGenerateBtn, (submitting || isMultipleSportsSelected || isAllSportsSelected) && {opacity:0.5}]).filter(Boolean)}
              >
                <Text style={styles.stadiumGenerateText}>{submitting? 'Submitting...' : (isMultipleSportsSelected || isAllSportsSelected) ? 'Select Single Sport' : 'Generate Slots'}</Text>
              </TouchableOpacity>
              
              {/* Removed manual "Send to Dashboard" button - now auto-sends after Generate Slots */}
            </View>
          )}
          <MultiDayTimeline
            styles={styles}
            show={showMultiTimeline}
            dateList={dateList}
            canvasUnits={canvasUnits as any}
            perUnitPerDate={perUnitPerDate}
            occupancyColor={occupancyColor}
            setSlotDetail={(v)=> setSlotDetail(v)}
          />
          {/* Removed per request: unit status green badges */}
          {mode==='custom' && (
            <View style={{marginTop:16}}>
              {/* DateInputs moved inside CustomRulesPanel for better control */}
              {deletedBackup && (
                <View style={{marginTop:8, marginBottom:8, padding:10, borderRadius:8, backgroundColor:'#fff3e0', borderWidth:1, borderColor:'#ffe0b2', flexDirection:'row', alignItems:'center', justifyContent:'space-between'}}>
                  <Text style={{color:'#6d4c41', fontSize:12}}>Deleted {deletedBackup.length} rule(s).</Text>
                  <View style={{flexDirection:'row', gap:8}}>
                    <TouchableOpacity onPress={undoResetCustom} style={{paddingHorizontal:10,paddingVertical:6, backgroundColor:'#2e7d32', borderRadius:6}}><Text style={{color:'#fff', fontWeight:'700'}}>Undo</Text></TouchableOpacity>
                  </View>
                </View>
              )}
              <CustomRulesPanel
                styles={styles}
                HOURS={HOURS}
                hourLabel12={hourLabel12}
                startDate={startDate}
                endDate={endDate}
                setStartDate={setStartDate}
                setEndDate={setEndDate}
                customDays={customDays}
                toggleCustomDay={toggleCustomDay}
                toggleCustomDayGroup={toggleCustomDayGroup}
                customExclusions={customExclusions}
                setCustomExclusions={setCustomExclusions}
                customHours={customHours}
                toggleCustomHour={toggleCustomHour}
                applyHourPreset={applyHourPreset}
                setCustomHours={setCustomHours}
                isHourLocked={isHourLocked}
                retainLastPrice={retainLastPrice}
                setRetainLastPrice={setRetainLastPrice as any}
                customAction={customAction}
                setCustomAction={setCustomAction as any}
                customPrice={customPrice}
                setCustomPrice={setCustomPrice}
                splitActive={footballSplitActive}
                customPriceHalf={customPriceHalf}
                setCustomPriceHalf={setCustomPriceHalf}
                customPriceFull={customPriceFull}
                setCustomPriceFull={setCustomPriceFull}
                customBasePrice={customBasePrice}
                setCustomBasePrice={setCustomBasePrice}
                customBasePriceHalf={customBasePriceHalf}
                setCustomBasePriceHalf={setCustomBasePriceHalf}
                customBasePriceFull={customBasePriceFull}
                setCustomBasePriceFull={setCustomBasePriceFull}
                customSlots={customSlots}
                isAllSportsSelected={isAllSportsSelected}
                slotsMap={slotsMap}
                layoutUnits={layoutUnits}
                quickSetCustomBasePrice={quickSetCustomBasePrice}
                editingRuleId={editingRuleId}
                cancelEdit={cancelEdit}
                deleteEditingRule={deleteEditingRule}
                stageCustomRule={stageCustomRule}
                showCustomRules={showCustomRules}
                setShowCustomRules={setShowCustomRules as any}
                customStaged={customStaged}
                setCustomStaged={setCustomStaged}
                removeStaged={removeStaged}
                editStaged={editStaged}
                formatRulePreview={formatRulePreview as any}
                customConflicts={customConflicts}
                describeRule={describeRule}
                existingRules={existingRules}
                expandedRules={expandedRules}
                toggleExpandRule={toggleExpandRule}
                loadExistingRule={loadExistingRule}
                selectMode={selectMode}
                setSelectMode={setSelectMode}
                selectedExisting={selectedExisting}
                setSelectedExisting={setSelectedExisting}
                toggleSelectExisting={toggleSelectExisting}
                deleteSelectedExisting={deleteSelectedExisting}
                bulkDeleting={bulkDeleting}
                deleteSingleRule={deleteSingleRule}
                focusRuleId={focusRuleId}
                customSuccess={customSuccess}
                sportType={selectedSportType}
                resetCustomRules={resetCustomRules}
                applyGroupPricing={applyGroupPricing}
                lastWeekdayPrice={lastWeekdayPrice}
                lastWeekendPrice={lastWeekendPrice}
              />
            </View>
          )}
        </View>
  {/* WeekSlotsPanel moved inside Stadium View for week mode */}
  {/* Removed legacy durations/evening cutoff/closed hours for Today */}

      {false && mode==='custom' && (
        <View style={[styles.section, {marginTop:16}]}>
          <CustomRulesPanel
          styles={styles}
          HOURS={HOURS}
          hourLabel12={hourLabel12}
          startDate={startDate}
          endDate={endDate}
          setStartDate={setStartDate}
          setEndDate={setEndDate}
          customDays={customDays}
          toggleCustomDay={toggleCustomDay}
          toggleCustomDayGroup={toggleCustomDayGroup}
          customExclusions={customExclusions}
          setCustomExclusions={setCustomExclusions}
          customHours={customHours}
          toggleCustomHour={toggleCustomHour}
          applyHourPreset={applyHourPreset}
          setCustomHours={setCustomHours}
          isHourLocked={isHourLocked}
          retainLastPrice={retainLastPrice}
          setRetainLastPrice={setRetainLastPrice as any}
          customAction={customAction}
          setCustomAction={setCustomAction as any}
          customPrice={customPrice}
          setCustomPrice={setCustomPrice}
          editingRuleId={editingRuleId}
          cancelEdit={cancelEdit}
          deleteEditingRule={deleteEditingRule}
          stageCustomRule={stageCustomRule}
          showCustomRules={showCustomRules}
          setShowCustomRules={setShowCustomRules as any}
          customStaged={customStaged}
          removeStaged={removeStaged}
          editStaged={editStaged}
          formatRulePreview={formatRulePreview as any}
          customConflicts={customConflicts}
          describeRule={describeRule}
          existingRules={existingRules}
          expandedRules={expandedRules}
          toggleExpandRule={toggleExpandRule}
          loadExistingRule={loadExistingRule}
          selectMode={selectMode}
          setSelectMode={setSelectMode}
          selectedExisting={selectedExisting}
          setSelectedExisting={setSelectedExisting}
          toggleSelectExisting={toggleSelectExisting}
          deleteSelectedExisting={deleteSelectedExisting}
          bulkDeleting={bulkDeleting}
          deleteSingleRule={deleteSingleRule}
          focusRuleId={focusRuleId}
          customSuccess={customSuccess}
        />
        </View>
      )}

      {/* Multiple sports selection warning */}
      {isMultipleSportsSelected && (
        <View style={{marginTop:16, backgroundColor:'#fff3cd', padding:12, borderRadius:8, borderWidth:1, borderColor:'#ffc107'}}>
          <Text style={{fontSize:14, fontWeight:'600', color:'#856404', marginBottom:4}}>⚠️ Multiple Sports Selected</Text>
          <Text style={{fontSize:12, color:'#856404'}}>
            Slot creation is disabled when multiple sports are selected. Please select units from a single sport only to create slots.
          </Text>
          <Text style={{fontSize:11, color:'#856404', marginTop:6}}>
            Selected: {selectedSportTypes.join(', ')}
          </Text>
        </View>
      )}

      {mode === 'custom' && (
        <SubmitBar 
          styles={styles} 
          mode={mode} 
          submitting={submitting || isMultipleSportsSelected || isAllSportsSelected} 
          weekRanges={weekRanges as any} 
          customStagedLen={customStaged.length} 
          onPress={(isMultipleSportsSelected || isAllSportsSelected) ? () => Alert.alert('Sport Selection Required', isAllSportsSelected ? 'Please select a specific sport (turf, basketball, etc.) to create slots' : 'Please select units from a single sport only') : submit} 
        />
      )}
      {mode==='week' && weekRanges.length>0 && weekRanges.every(r=> r.locked) && (
        <Text style={{marginTop:8, fontSize:12, color:'#d32f2f', fontWeight:'600'}}>All ranges locked. Add a new range to extend or edit in My Slots.</Text>
      )}
      {slotDetail && (
        <SlotDetailModal
          visible={!!slotDetail}
          onClose={()=> setSlotDetail(null)}
          unitId={slotDetail.unitId}
          unitName={layoutUnits.find(u=> u._id===slotDetail.unitId)?.name}
          date={slotDetail.date}
          hour={slotDetail.hour}
          slots={(slotsMap[slotDetail.unitId]||[]).filter(s=> new Date(s.startTime).getHours()===slotDetail.hour)}
        />
      )}
      {showCalendar && mode==='custom' && (
        <View style={styles.calendarOverlay}>
          <View style={styles.calendarCard}>
            <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
              <TouchableOpacity onPress={()=> setCalendarCursor(c=> { const d=new Date(c); d.setMonth(d.getMonth()-1); return d; })}><Text style={styles.calendarNav}>{'<'}</Text></TouchableOpacity>
              <Text style={styles.calendarMonthLabel}>{calendarCursor.toLocaleDateString(undefined,{ month:'long', year:'numeric'})}</Text>
              <TouchableOpacity onPress={()=> setCalendarCursor(c=> { const d=new Date(c); d.setMonth(d.getMonth()+1); return d; })}><Text style={styles.calendarNav}>{'>'}</Text></TouchableOpacity>
            </View>
            <View style={styles.calendarDayHeaderRow}>
              {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=> <Text key={d} style={styles.calendarDayHeader}>{d}</Text>)}
            </View>
            {(() => {
              // Build day grid starting Monday
              const first = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(),1);
              const startDow = (first.getDay()+6)%7; // 0..6 Monday start
              const daysInMonth = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth()+1,0).getDate();
              const cells: Array<{date:Date|null}> = [];
              for(let i=0;i<startDow;i++) cells.push({date:null});
              for(let d=1; d<=daysInMonth; d++) cells.push({date:new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), d)});
              const rows: any[]=[]; for(let i=0;i<cells.length;i+=7) rows.push(cells.slice(i,i+7));
              const sDate = startDate? new Date(startDate): null; const eDate = endDate? new Date(endDate): null;
              const isBetween = (d:Date)=> sDate && eDate && d>=sDate && d<=eDate;
              return (
                <View>
          {rows.map((r: Array<{date:Date|null}>,ri:number)=> (
                    <View key={ri} style={{flexDirection:'row'}}>
            {r.map((c:{date:Date|null},ci:number)=> {
                        if(!c.date) return <View key={ci} style={styles.calendarCellEmpty} />;
                        const dStr = c.date.toISOString().slice(0,10);
                        const selectedStart = startDate===dStr;
                        const selectedEnd = endDate===dStr;
                        const inRange = !selectedStart && !selectedEnd && isBetween(c.date);
                        const disabled = false; // placeholder for blackout logic
                        return (
                          <TouchableOpacity
                            key={ci}
                            disabled={disabled}
                            onPress={()=> {
                              if(!startDate || (startDate && endDate)){
                                setStartDate(dStr); setEndDate(''); setCalendarSelectingEnd(true);
                              } else if(calendarSelectingEnd){
                                if(new Date(dStr) < new Date(startDate)) { setEndDate(startDate); setStartDate(dStr); }
                                else setEndDate(dStr);
                                setCalendarSelectingEnd(false);
                              } else {
                                setStartDate(dStr); setEndDate(''); setCalendarSelectingEnd(true);
                              }
                            }}
                            style={([styles.calendarCell, selectedStart && styles.calendarCellStart, selectedEnd && styles.calendarCellEnd, inRange && styles.calendarCellInRange]).filter(Boolean)}
                          >
                            <Text style={[styles.calendarCellText, (selectedStart||selectedEnd||inRange) && {color:'#fff', fontWeight:'700'}]}>{c.date.getDate()}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ))}
                </View>
              );
            })()}
            <View style={{flexDirection:'row', justifyContent:'space-between', marginTop:12}}>
              <TouchableOpacity onPress={()=> { setShowCalendar(false); }}><Text style={styles.calendarAction}>Close</Text></TouchableOpacity>
              <TouchableOpacity onPress={()=> { setShowCalendar(false); if(startDate && !endDate) { setEndDate(startDate); } }}><Text style={styles.calendarAction}>Apply</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      )}
      {conflictExplain && (
        <View style={styles.conflictOverlay}>
          <View style={styles.conflictCard}>
            <Text style={styles.conflictTitle}>Conflict: {conflictExplain.title}</Text>
            {conflictExplain.lines.slice(0,8).map((l,i)=>(<Text key={i} style={styles.conflictLine}>• {l}</Text>))}
            {conflictExplain.lines.length>8 && <Text style={styles.conflictLine}>…and {conflictExplain.lines.length-8} more</Text>}
            <TouchableOpacity onPress={()=> setConflictExplain(null)} style={[styles.modeBtnSmall,{marginTop:12, backgroundColor:'#1976d2', borderColor:'#1976d2'}]}><Text style={[styles.modeBtnSmallText,{color:'#fff'}]}>Close</Text></TouchableOpacity>
          </View>
        </View>
      )}
  {/* Conflict detection effect: mark bundles/children with mismatched availability */}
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
  ,todayTitle:{ fontSize:20, fontWeight:'700' }
  ,todayDatePill:{ backgroundColor:'#eceff1', paddingVertical:6, paddingHorizontal:12, borderRadius:20, alignSelf:'flex-start', marginTop:6 }
  ,todayDateText:{ fontSize:12, fontWeight:'600', color:'#37474f' }
  ,statusChip:{ backgroundColor:'#ffffff', borderWidth:1, borderColor:'#cfd8dc', paddingVertical:4, paddingHorizontal:10, borderRadius:18 }
  ,statusChipText:{ fontSize:11, fontWeight:'600' }
  ,quickBtn:{ backgroundColor:'#455a64', paddingVertical:6, paddingHorizontal:12, borderRadius:20 }
  ,quickBtnText:{ color:'#fff', fontSize:11, fontWeight:'600' }
  ,basePriceBox:{ flexDirection:'row', alignItems:'center', backgroundColor:'#fff', padding:6, borderRadius:12, borderWidth:1, borderColor:'#cfd8dc' }
  ,presetBtn:{ backgroundColor:'#ffffff', borderWidth:1, borderColor:'#cfd8dc', paddingVertical:6, paddingHorizontal:12, borderRadius:20 }
  ,presetText:{ fontSize:11, fontWeight:'600' }
  ,todayHourBox:{ width:80, height:70, marginRight:6, borderRadius:10, padding:6, justifyContent:'space-between' }
  ,todayHourSelected:{ borderWidth:2, borderColor:'#ff9800' }
  ,todayHourText:{ fontSize:11, fontWeight:'700', color:'#fff' }
  ,todayHourPrice:{ fontSize:11, color:'#fff' }
  ,todayEditor:{ marginTop:16, backgroundColor:'#fff', padding:12, borderRadius:12, borderWidth:1, borderColor:'#e0e0e0' }
  ,todayStagedBar:{ marginTop:18, backgroundColor:'#fff3e0', padding:12, borderRadius:12, borderWidth:1, borderColor:'#ffe0b2' }
  ,stagedChip:{ flexDirection:'row', alignItems:'center', backgroundColor:'#fafafa', borderWidth:1, borderColor:'#e0e0e0', paddingVertical:4, paddingHorizontal:8, borderRadius:16, gap:6 }
  ,stagedChipText:{ fontSize:11, fontWeight:'600', marginRight:4 }
  ,unitChip:{ backgroundColor:'#ffffff', borderWidth:1, borderColor:'#90a4ae', paddingVertical:6, paddingHorizontal:10, borderRadius:14, marginTop:6 }
  ,unitChipActive:{ backgroundColor:'#1976d2', borderColor:'#1976d2' }
  ,unitChipText:{ fontSize:11, fontWeight:'600', color:'#000' }
  ,actionCard:{ paddingVertical:10, paddingHorizontal:14, borderRadius:14, minWidth:90, alignItems:'center', justifyContent:'center' }
  ,actionCardLabel:{ color:'#fff', fontSize:11, fontWeight:'700', textTransform:'uppercase', letterSpacing:0.5 }
  ,statusBadge:{ backgroundColor:'#2e7d32', paddingVertical:4, paddingHorizontal:10, borderRadius:20 }
  ,statusBadgeText:{ color:'#fff', fontSize:11, fontWeight:'600' }
  ,toggleRow:{ flexDirection:'row', alignItems:'center', gap:6, backgroundColor:'#17364d', paddingHorizontal:10, paddingVertical:6, borderRadius:14 }
  ,toggleLabel:{ color:'#fff', fontSize:11, fontWeight:'600' }
  ,conflictOverlay:{ position:'absolute', top:0, left:0, right:0, bottom:0, backgroundColor:'rgba(0,0,0,0.55)', justifyContent:'center', alignItems:'center', padding:24 }
  ,conflictCard:{ backgroundColor:'#0f2234', borderRadius:16, padding:18, width:'85%', maxWidth:420, borderWidth:1, borderColor:'#1d3d57' }
  ,conflictTitle:{ color:'#fff', fontSize:16, fontWeight:'700', marginBottom:8 }
  ,conflictLine:{ color:'#cfd8dc', fontSize:11, marginTop:2 }
  ,sportRow:{ flexDirection:'row', alignItems:'flex-start', paddingVertical:4, paddingHorizontal:4, gap:28 }
  ,sportGridWrapper:{ flexDirection:'row', flexWrap:'wrap', gap:28, paddingVertical:4 }
  ,sportCard:{ width:360, padding:14, borderRadius:24, backgroundColor:'#0d1f30', borderWidth:2, borderColor:'#1d425f', alignItems:'center', justifyContent:'flex-start' }
  ,sportCardLabel:{ color:'#fff', fontSize:13, fontWeight:'700', marginBottom:6, textTransform:'capitalize' }
  ,calendarOverlay:{ position:'absolute', top:0, left:0, right:0, bottom:0, backgroundColor:'rgba(0,0,0,0.55)', justifyContent:'center', alignItems:'center', padding:20 }
  ,calendarCard:{ width:'90%', maxWidth:420, backgroundColor:'#0f2234', borderRadius:16, padding:16, borderWidth:1, borderColor:'#1d3d57' }
  ,calendarNav:{ color:'#fff', fontSize:18, fontWeight:'700', paddingHorizontal:12 }
  ,calendarMonthLabel:{ color:'#fff', fontSize:16, fontWeight:'700' }
  ,calendarDayHeaderRow:{ flexDirection:'row', marginTop:10 }
  ,calendarDayHeader:{ flex:1, textAlign:'center', color:'#90caf9', fontSize:11, fontWeight:'600', paddingVertical:4 }
  ,calendarCell:{ flex:1, aspectRatio:1, margin:2, borderRadius:10, backgroundColor:'#17364d', justifyContent:'center', alignItems:'center' }
  ,calendarCellEmpty:{ flex:1, aspectRatio:1, margin:2, borderRadius:10 }
  ,calendarCellText:{ color:'#90caf9', fontSize:13, fontWeight:'600' }
  ,calendarCellStart:{ backgroundColor:'#1976d2' }
  ,stadiumGenerateBtn:{ backgroundColor:'#1976d2', borderRadius:16, paddingVertical:14, alignItems:'center', justifyContent:'center', shadowColor:'#000', shadowOpacity:0.25, shadowRadius:6, elevation:3 }
  ,stadiumGenerateText:{ color:'#fff', fontSize:16, fontWeight:'700', letterSpacing:0.5 }
  ,sendToDashboardBtn:{ backgroundColor:'#9b59b6', borderRadius:16, paddingVertical:14, alignItems:'center', justifyContent:'center', shadowColor:'#000', shadowOpacity:0.25, shadowRadius:6, elevation:3 }
  ,sendToDashboardText:{ color:'#fff', fontSize:15, fontWeight:'600', letterSpacing:0.3 }
  ,calendarCellEnd:{ backgroundColor:'#1976d2' }
  ,calendarCellInRange:{ backgroundColor:'#1b4a6d' }
  ,calendarAction:{ color:'#64b5f6', fontSize:13, fontWeight:'700' }
});

export default CreateSlotsScreen;
