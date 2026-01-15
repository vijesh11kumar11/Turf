import React from 'react';
import * as ReactDOM from 'react-dom';
import { View, Text, TextInput, Platform, Alert } from 'react-native';
import TouchableOpacity from '../../components/common/TouchableOpacity';
import MiniPitch from './MiniPitch';
import DateInputs from './DateInputs';
import TimeRangeSlider from './TimeRangeSlider';
import { formatRulePreview } from '../../utils/slots';

export interface CustomRulesPanelProps {
  styles:any;
  HOURS:number[];
  hourLabel12:(h:number)=>string;
  startDate:string; endDate:string;
  setStartDate:(v:string)=>void; setEndDate:(v:string)=>void;
  customDays:number[]; toggleCustomDay:(d:number)=>void; toggleCustomDayGroup:(g:'weekdays'|'weekend')=>void;
  customExclusions:string; setCustomExclusions:(v:string)=>void;
  customHours:number[]; toggleCustomHour:(h:number)=>void; applyHourPreset:(p:'all'|'peak'|'morning'|'offpeak')=>void; setCustomHours:(h:number[])=>void; isHourLocked:(h:number)=>boolean;
  retainLastPrice:boolean; setRetainLastPrice:(b:boolean|((p:boolean)=>boolean))=>void;
  customAction:'CLOSE'|'PRICE'|'OPEN'|undefined; setCustomAction:(a:('CLOSE'|'PRICE'|'OPEN'|undefined)|((p:'CLOSE'|'PRICE'|'OPEN'|undefined)=>'CLOSE'|'PRICE'|'OPEN'|undefined))=>void;
  customPrice:string; setCustomPrice:(v:string)=>void;
  editingRuleId?:string; cancelEdit:()=>void; deleteEditingRule:()=>void;
  stageCustomRule:()=>void;
  showCustomRules:boolean; setShowCustomRules:(b:boolean|((p:boolean)=>boolean))=>void;
  customStaged:any[]; removeStaged:(id:string)=>void; editStaged:(id:string)=>void; formatRulePreview:(r:any)=>string;
  setCustomStaged?: (val:any)=>void;
  customConflicts:any[]; describeRule:(er:any)=>string;
  existingRules:any[]; expandedRules:string[]; toggleExpandRule:(id:string)=>void; loadExistingRule:(er:any)=>void;
  selectMode:boolean; setSelectMode:(b:boolean)=>void; selectedExisting:string[]; setSelectedExisting:(v:string[])=>void; toggleSelectExisting:(id:string)=>void; deleteSelectedExisting:()=>void; bulkDeleting:boolean; deleteSingleRule:(id:string)=>void;
  focusRuleId?:string; customSuccess:string;
  // New props for split pricing and base price
  splitActive?:boolean;
  customPriceHalf?:string; setCustomPriceHalf:(v:string)=>void;
  customPriceFull?:string; setCustomPriceFull:(v:string)=>void;
  customBasePrice?:string; setCustomBasePrice?:(v:string)=>void;
  customBasePriceHalf?:string; setCustomBasePriceHalf?:(v:string)=>void;
  customSlots?:any[]; // Slot array with status, price, pending states
  customBasePriceFull?:string; setCustomBasePriceFull?:(v:string)=>void;
  quickSetCustomBasePrice?:()=>void;
  sportType?:string; // 'football', 'basketball', 'golf', etc.
  // Apply group/day pricing helper
  applyGroupPricing?: (opts: { type: 'group' | 'day'; group?: 'weekdays' | 'weekend'; day?: number; price: string })=>void;
  // Track last weekday and weekend prices
  lastWeekdayPrice?: string;
  lastWeekendPrice?: string;
  // Optional: handler to reset ALL custom rules (staged + existing).
  // If provided, this will be called after user confirms reset.
  resetCustomRules?: ()=>void;
  // Multi-sport read-only view support
  isAllSportsSelected?: boolean;
  slotsMap?: Record<string, any[]>;
  layoutUnits?: any[];
}

const CustomRulesPanel: React.FC<CustomRulesPanelProps> = (p) => {
  const dayNamesShort=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const [infoIdx, setInfoIdx] = React.useState<number|undefined>(undefined);
  const [dayOverridePrice, setDayOverridePrice] = React.useState('');
  const [multiSportPopupIdx, setMultiSportPopupIdx] = React.useState<number | undefined>(undefined);
  const popupRef = React.useRef<HTMLDivElement | null>(null as any);
  // Point 7: Range mode state - 'view' | 'create'
  const [rangeMode, setRangeMode] = React.useState<'view'|'create'>('view');
  const [showDuplicateWarning, setShowDuplicateWarning] = React.useState(false);
  // Modal state for editing existing range
  const [showEditModal, setShowEditModal] = React.useState(false);
  const [editingRange, setEditingRange] = React.useState<any>(null);
  const [showRangeList, setShowRangeList] = React.useState(false);
  // Modal-specific form state
  const [modalStartDate, setModalStartDate] = React.useState('');
  const [modalEndDate, setModalEndDate] = React.useState('');
  const [modalShowWeekdaysSlider, setModalShowWeekdaysSlider] = React.useState(false);
  const [modalShowWeekendSlider, setModalShowWeekendSlider] = React.useState(false);
  const [modalStagedRules, setModalStagedRules] = React.useState<any[]>([]);
  // Time range slider visibility
  const [showWeekdaysSlider, setShowWeekdaysSlider] = React.useState(false);
  const [showWeekendSlider, setShowWeekendSlider] = React.useState(false);
  // Track which range is active for timeline display
  const [activeRangeKey, setActiveRangeKey] = React.useState<string | null>(null);
  
  // Extract existing ranges for editing in modal
  const getExistingRangesForEdit = (dateStart: string, dateEnd: string, dayGroup: 'weekdays' | 'weekend') => {
    if(!dateStart || !dateEnd) return [];
    
    const days = dayGroup === 'weekdays' ? [1,2,3,4,5] : [6,7];
    
    // Look in customStaged first, then existingRules
    const allRules = [...p.customStaged, ...p.existingRules];
    
    // Find all rules for this date range and day group
    const relevantRules = allRules.filter((rule: any) => {
      const matchesDateRange = rule.date_start === dateStart && rule.date_end === dateEnd;
      const matchesDays = rule.days?.some((d: number) => days.includes(d));
      return matchesDateRange && matchesDays && rule.action === 'PRICE';
    });
    
    console.log('🔍 getExistingRangesForEdit:', dayGroup, 'found', relevantRules.length, 'rules');
    
    // Convert rules to time ranges format
    const existingRanges: Array<{id: string; startTime: string; endTime: string; price: number}> = [];
    relevantRules.forEach((rule: any) => {
      if(rule.timeRanges && Array.isArray(rule.timeRanges)){
        rule.timeRanges.forEach((tr: any) => {
          existingRanges.push({
            id: `${rule._id || rule.id}-${tr.start}`,
            startTime: tr.start,
            endTime: tr.end,
            price: parseInt(rule.price) || 0
          });
        });
      }
    });
    
    console.log('📦 Converted to', existingRanges.length, 'time ranges:', existingRanges);
    return existingRanges;
  };

  React.useEffect(()=>{
    if(typeof document === 'undefined') return;
    const handler = (ev: MouseEvent) => {
      if(!popupRef.current) return;
      if(!popupRef.current.contains(ev.target as Node)) {
        setMultiSportPopupIdx(undefined);
      }
    };
    if(multiSportPopupIdx !== undefined) document.addEventListener('mousedown', handler);
    return ()=> { document.removeEventListener('mousedown', handler); };
  },[multiSportPopupIdx]);
  
  // Calculate slot counts based on staged and existing rules for this range
  const { openSlots, closedSlots, pricedSlots } = React.useMemo(() => {
    const slotStates: Record<number, 'open'|'closed'|'priced'> = {};
    // Initialize all 48 slots as open
    for(let i=0; i<48; i++) slotStates[i] = 'open';
    
    // Apply existing rules first
    p.existingRules.forEach((rule:any) => {
      if(!p.startDate || !p.endDate) return;
      const ruleStart = new Date(rule.date_start);
      const ruleEnd = new Date(rule.date_end);
      const rangeStart = new Date(p.startDate);
      const rangeEnd = new Date(p.endDate);
      
      // Check if rule overlaps with current range
      if(ruleEnd < rangeStart || ruleStart > rangeEnd) return;
      
      // Check if rule applies to selected days
      const ruleDays = rule.days_of_week;
      const hasMatchingDay = p.customDays.some(d => (ruleDays & (1 << (d-1))) !== 0);
      if(!hasMatchingDay) return;
      
      // Apply rule to matching hours
      const hours = rule.time_ranges ? rule.time_ranges.flatMap((tr:any) => {
        const [sh, sm] = tr.start.split(':').map(Number);
        const [eh, em] = tr.end.split(':').map(Number);
        const startIdx = sh*2 + (sm >= 30 ? 1 : 0);
        const endIdx = eh*2 + (em > 0 && em < 30 ? 0 : em >= 30 ? 1 : 0);
        const result = [];
        for(let i = startIdx; i < endIdx && i < 48; i++) result.push(i);
        return result;
      }) : [];
      
      hours.forEach((h:number) => {
        if(rule.action === 'CLOSE') slotStates[h] = 'closed';
        else if(rule.action === 'PRICE') slotStates[h] = 'priced';
      });
    });
    
    // Apply staged rules (override existing)
    p.customStaged.forEach((rule:any) => {
      if(!p.startDate || !p.endDate) return;
      const ruleStart = new Date(rule.date_start);
      const ruleEnd = new Date(rule.date_end);
      const rangeStart = new Date(p.startDate);
      const rangeEnd = new Date(p.endDate);
      
      if(ruleEnd < rangeStart || ruleStart > rangeEnd) return;
      
      const hasMatchingDay = rule.days.some((d:number) => p.customDays.includes(d));
      if(!hasMatchingDay) return;
      
      (rule.hours || []).forEach((h:number) => {
        if(rule.action === 'CLOSE') slotStates[h] = 'closed';
        else if(rule.action === 'PRICE') slotStates[h] = 'priced';
      });
    });
    
    const open = Object.values(slotStates).filter(s => s === 'open').length;
    const closed = Object.values(slotStates).filter(s => s === 'closed').length;
    const priced = Object.values(slotStates).filter(s => s === 'priced').length;
    
    return { openSlots: open, closedSlots: closed, pricedSlots: priced };
  }, [p.customStaged, p.existingRules, p.startDate, p.endDate, p.customDays]);
  
  // Point 7: Check for duplicate date range
  const checkDuplicateRange = () => {
    if(!p.startDate || !p.endDate) return false;
    const rangeStart = new Date(p.startDate);
    const rangeEnd = new Date(p.endDate);
    
    const duplicate = p.existingRules.some((rule: any) => {
      const ruleStart = new Date(rule.date_start);
      const ruleEnd = new Date(rule.date_end);
      return ruleStart.getTime() === rangeStart.getTime() && ruleEnd.getTime() === rangeEnd.getTime();
    });
    return duplicate;
  };
  
  const handleCreateNewClick = () => {
    // Toggle: if already in create mode, close it (go back to view)
    if(rangeMode === 'create'){
      setRangeMode('view');
      return;
    }
    // Otherwise check for duplicates and open create mode
    if(checkDuplicateRange()){
      setShowDuplicateWarning(true);
      return;
    }
    setRangeMode('create');
  };
  
  // Handler to show range list
  const handleEditExistingClick = () => {
    setShowRangeList(!showRangeList);
  };
  
  // Handler to open edit modal with selected range
  const openEditModal = (dateStart: string, dateEnd: string, rules: any[]) => {
    setEditingRange({ dateStart, dateEnd, rules });
    // Pre-fill modal form with existing data
    setModalStartDate(dateStart);
    setModalEndDate(dateEnd);
    setModalStagedRules([...rules]); // Clone existing rules
    setShowEditModal(true);
    setShowRangeList(false);
  };
  
  // Handler to save edited range
  const saveEditedRange = () => {
    if(!modalStartDate || !modalEndDate || modalStagedRules.length === 0) {
      Alert.alert('Missing Data', 'Please configure at least one pricing rule');
      return;
    }
    
    // Remove old rules for this date range
    const oldRangeKey = `${editingRange.dateStart}|${editingRange.dateEnd}`;
    const filteredStaged = p.customStaged.filter((rule: any) => {
      const ruleKey = `${rule.date_start}|${rule.date_end}`;
      return ruleKey !== oldRangeKey;
    });
    
    // Add updated rules
    const updatedStaged = [...filteredStaged, ...modalStagedRules];
    
    // Update parent state
    if(p.setCustomStaged) {
      p.setCustomStaged(updatedStaged);
    }
    
    // Close modal and reset state
    setShowEditModal(false);
    setEditingRange(null);
    setModalStagedRules([]);
    setModalShowWeekdaysSlider(false);
    setModalShowWeekendSlider(false);
    
    Alert.alert('Success', 'Range updated successfully');
  };
  
  // Modal-specific processTimeRanges
  const processModalTimeRanges = (ranges: any[], dayGroup: 'weekdays' | 'weekend', showInTimeline: boolean) => {
    if(!modalStartDate || !modalEndDate){
      Alert.alert('Dates Required', 'Please select start and end date first');
      return;
    }
    
    const days = dayGroup === 'weekdays' ? [1,2,3,4,5] : [6,7];
    
    console.log('📦 Processing modal ranges:', ranges.length, 'for', dayGroup);
    
    // STEP 1: Remove old rules for this day group in this date range
    const filteredRules = modalStagedRules.filter((rule: any) => {
      const matchesDateRange = rule.date_start === modalStartDate && rule.date_end === modalEndDate;
      const matchesDays = rule.days?.some((d: number) => days.includes(d));
      return !(matchesDateRange && matchesDays);
    });
    
    // STEP 2: Add new rules from ranges
    const newRules = ranges.map((range: any, idx: number) => {
      // Convert time range to hours array
      const startHour = parseInt(range.startTime.split(':')[0]);
      const startMin = parseInt(range.startTime.split(':')[1]);
      const endHour = parseInt(range.endTime.split(':')[0]);
      const endMin = parseInt(range.endTime.split(':')[1]);
      
      const startIdx = startHour * 2 + (startMin >= 30 ? 1 : 0);
      const endIdx = endHour * 2 + (endMin > 0 ? 1 : 0);
      
      const hours = [];
      for (let i = startIdx; i < endIdx && i < 48; i++) {
        hours.push(i);
      }
      
      return {
        id: `modal-${dayGroup}-${Date.now()}-${idx}`,
        date_start: modalStartDate,
        date_end: modalEndDate,
        days: days,
        action: 'PRICE',
        price: parseInt(range.price) || 0,
        hours: hours, // IMPORTANT: Add hours array for rebuildCustomSlots
        timeRanges: [{ start: range.startTime, end: range.endTime }],
        showInTimeline: showInTimeline
      };
    });
    
    setModalStagedRules([...filteredRules, ...newRules]);
    console.log('✅ Modal rules updated:', filteredRules.length + newRules.length, 'total');
  };
  
  // Convert time ranges to slot rules - DIRECT STAGING (no state dependency)
  const processTimeRanges = (ranges: any[], dayGroup: 'weekdays' | 'weekend', showInTimeline: boolean) => {
    if(!p.startDate || !p.endDate){
      Alert.alert('Dates Required', 'Please select start and end date first');
      return;
    }
    
    const days = dayGroup === 'weekdays' ? [1,2,3,4,5] : [6,7];
    
    console.log('📦 Processing', ranges.length, 'time ranges for', dayGroup, 'showInTimeline:', showInTimeline);
    
    // Build time ranges helper function
    const buildRangesFromHours = (hours: number[]) => {
      if(!hours.length) return [];
      const sorted = [...hours].sort((a,b)=>a-b);
      const ranges: Array<{start:string; end:string}> = [];
      let start = sorted[0];
      let prev = sorted[0];
      for(let i=1; i<sorted.length; i++){
        if(sorted[i] !== prev+1){
          const sh = Math.floor(start/2); const sm = (start%2)*30;
          const eh = Math.floor((prev+1)/2); const em = ((prev+1)%2)*30;
          ranges.push({ start:`${sh.toString().padStart(2,'0')}:${sm.toString().padStart(2,'0')}`, end:`${eh.toString().padStart(2,'0')}:${em.toString().padStart(2,'0')}` });
          start = sorted[i];
        }
        prev = sorted[i];
      }
      const sh = Math.floor(start/2); const sm = (start%2)*30;
      const eh = Math.floor((prev+1)/2); const em = ((prev+1)%2)*30;
      ranges.push({ start:`${sh.toString().padStart(2,'0')}:${sm.toString().padStart(2,'0')}`, end:`${eh.toString().padStart(2,'0')}:${em.toString().padStart(2,'0')}` });
      return ranges;
    };
    
    // Stage each range directly without using state variables
    ranges.forEach(range => {
      const startHour = parseInt(range.startTime.split(':')[0]);
      const startMin = parseInt(range.startTime.split(':')[1]);
      const endHour = parseInt(range.endTime.split(':')[0]);
      const endMin = parseInt(range.endTime.split(':')[1]);
      
      const startIdx = startHour * 2 + (startMin >= 30 ? 1 : 0);
      const endIdx = endHour * 2 + (endMin > 0 ? 1 : 0);
      
      const hours = [];
      for (let i = startIdx; i < endIdx && i < 48; i++) {
        hours.push(i);
      }
      
      console.log('  ⏰ Range:', range.startTime, '-', range.endTime, '=', hours.length, 'hours, Price:', range.price);
      
      if(hours.length > 0 && p.setCustomStaged){
        const timeRanges = buildRangesFromHours(hours);
        const newRule = {
          id: `temp-${Date.now()}-${Math.random()}`,
          action: 'PRICE' as const,
          price: parseFloat(range.price),
          date_start: p.startDate,
          date_end: p.endDate,
          days: [...days],
          hours: [...hours],
          timeRanges: timeRanges,
          exclusions: [],
          showInTimeline: showInTimeline // NEW FLAG
        };
        
        console.log('  ✅ Staging rule directly:', newRule);
        
        // Add to staged rules directly
        p.setCustomStaged((prev: any[]) => [...prev, newRule]);
      }
    });
    
    console.log('✅ All ranges processed and staged');
  };
  
  return (
    <View style={{marginTop:20}}>
      {/* Point 7: Create New Range and Edit Existing Range buttons */}
      <View style={{flexDirection:'row', gap:12, marginBottom:16}}>
        <TouchableOpacity 
          onPress={handleCreateNewClick}
          style={{flex:1, paddingHorizontal:16, paddingVertical:12, backgroundColor:'#1976d2', borderRadius:8, alignItems:'center'}}
        >
          <Text style={{fontSize:13, fontWeight:'700', color:'#fff'}}>Create New Range</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          onPress={handleEditExistingClick}
          style={{flex:1, paddingHorizontal:16, paddingVertical:12, backgroundColor:'#17364d', borderColor:'#275372', borderWidth:1, borderRadius:8, alignItems:'center'}}
        >
          <Text style={{fontSize:13, fontWeight:'700', color:'#e1f5fe'}}>Edit Existing Range</Text>
        </TouchableOpacity>
      </View>
      
      {/* Hours section - ALWAYS VISIBLE */}
      <Text style={p.styles.label}>Hours</Text>
      <View style={{marginTop:16, marginHorizontal:-4}}>
        <View style={{flexDirection:'row', flexWrap:'wrap'}}>
          {Array.from({length:48},(_,i)=>i).map(halfIdx=> {
            const isSelected = p.customHours.includes(halfIdx);
            const isLocked = p.isHourLocked(halfIdx);
            const slot = p.customSlots?.[halfIdx];
            const hour = Math.floor(halfIdx/2);
            const minute = (halfIdx % 2) * 30;
            const period = hour < 12 ? 'AM' : 'PM';
            const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
            const timeLabel = `${displayHour}:${minute.toString().padStart(2,'0')} ${period}`;
            
            // Determine overlay and badge from slot state
            let overlay: string | undefined;
            let badgeType: 'open'|'closed'|'price'|undefined;
            let badgeValue: number|undefined;
            
            if(slot?.status==='closed'){ overlay='rgba(198,40,40,0.55)'; badgeType='closed'; }
            else if(slot?.status==='priced'){ overlay='rgba(25,118,210,0.28)'; badgeType='price'; badgeValue=slot.price; }
            
            const badgeStyle = badgeType==='closed'? {backgroundColor:'#c62828'} : badgeType==='price'? {backgroundColor:'#0d47a1'} : {};
            const badgeLabel = badgeType==='closed'? 'Closed' : badgeType==='price' && !p.splitActive? `₹${badgeValue}` : '';
            
            // If All Sports is selected, render read-only multi-sport icon tile similar to TodaySlotsPanel
            if(p.isAllSportsSelected && p.slotsMap && p.layoutUnits){
              const getSportIcon = (sport: string) => {
                const normalized = sport.toLowerCase();
                if(normalized.includes('basket')) return '🏀';
                if(normalized.includes('golf')) return '⛳';
                if(normalized.includes('cricket')) return '🏏';
                if(normalized.includes('tennis')) return '🎾';
                if(normalized.includes('badminton')) return '🏸';
                return '⚽';
              };
              // Build sport keys from layoutUnits and existing slot rule-derived info (use layoutUnits mapping)
              const sportsSet = new Set<string>();
              p.layoutUnits.forEach((u:any)=> {
                const unitSport = (u.sportId?.name || u.metadata?.sport || 'football').toString().toLowerCase();
                sportsSet.add(unitSport);
              });
              const sportsArray = Array.from(sportsSet);
              const displaySports = sportsArray.slice(0,2);
              return (
                <View key={halfIdx} style={{backgroundColor:'transparent', padding:4, justifyContent:'flex-start', alignItems:'center', position:'relative'}}>
                  <View style={{width:72, height:48, flexDirection:'row', borderRadius:4, overflow:'hidden', backgroundColor:'#1d3c56'}}>
                    {displaySports[0] && (
                      <TouchableOpacity
                        onPress={()=> setMultiSportPopupIdx(halfIdx)}
                        style={{flex:1, alignItems:'center', justifyContent:'center', borderRightWidth:1, borderColor:'#456'}}
                      >
                        <Text style={{fontSize:20}}>{getSportIcon(displaySports[0])}</Text>
                      </TouchableOpacity>
                    )}
                    {displaySports[1] && (
                      <TouchableOpacity
                        onPress={()=> setMultiSportPopupIdx(halfIdx)}
                        style={{flex:1, alignItems:'center', justifyContent:'center', borderRightWidth:1, borderColor:'#456'}}
                      >
                        <Text style={{fontSize:20}}>{getSportIcon(displaySports[1])}</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={()=> setMultiSportPopupIdx(halfIdx)} style={{flex:1, alignItems:'center', justifyContent:'center'}}>
                      <Text style={{fontSize:16, color:'#90caf9', fontWeight:'800'}}>⋮</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{marginTop:4, backgroundColor:'#0d2233', paddingHorizontal:6, paddingVertical:2, borderRadius:6}}>
                    <Text style={{fontSize:10, fontWeight:'600', color:'#fff'}}>{timeLabel}</Text>
                  </View>
                  {/* Popup showing per-sport details (rendered via portal on web) */}
                  {multiSportPopupIdx === halfIdx && (() => {
                    const slotsMapLocal = p.slotsMap || {};
                    const layoutUnitsLocal = p.layoutUnits || [];
                    const popupInner = (
                      <View style={{
                        backgroundColor: '#0d2233',
                        borderRadius:8,
                        paddingVertical:10,
                        paddingHorizontal:12,
                        borderWidth:2,
                        borderColor:'#275372',
                        minWidth:220,
                        elevation:10,
                        shadowColor:'#000',
                        shadowOffset:{width:0, height:4},
                        shadowOpacity:0.3,
                        shadowRadius:8
                      }}>
                        <TouchableOpacity onPress={()=> setMultiSportPopupIdx(undefined)} style={{position:'absolute', top:4, right:4, padding:4}}>
                          <Text style={{fontSize:14, color:'#fff', fontWeight:'800'}}>✕</Text>
                        </TouchableOpacity>
                        <Text style={{fontSize:12, fontWeight:'700', color:'#fff', marginBottom:8}}>{timeLabel}</Text>
                        {(() => {
                          const out: any[] = [];
                          const sportsSet = new Set<string>();
                          // from layoutUnits
                          p.layoutUnits?.forEach((u:any)=> {
                            const unitSport = (u.sportId?.name || u.metadata?.sport || 'football').toString().toLowerCase();
                            sportsSet.add(unitSport);
                          });
                          const sportsArrayLocal = Array.from(sportsSet);
                          sportsArrayLocal.forEach(sport => {
                            const units = (layoutUnitsLocal || []).filter((u:any)=> ((u.sportId?.name || u.metadata?.sport)||'').toString().toLowerCase() === sport);
                            const unitStatuses: any[] = [];
                            const halfIdxLocal = halfIdx;
                            const hour = Math.floor(halfIdxLocal/2);
                            const minute = (halfIdxLocal%2) ? 30 : 0;
                            units.forEach((u:any)=> {
                              const list = slotsMapLocal[u._id] || [];
                              const matched = list.find((ss:any)=> {
                                const d = new Date(ss.startTime);
                                return d.getHours() === hour && d.getMinutes() === minute;
                              });
                              if(matched){
                                unitStatuses.push({ id: u._id, name: u.name || u._id, status: matched.status, price: matched.price });
                              }
                            });
                            out.push({ sport, units: unitStatuses });
                          });

                          const getSportIcon = (sport: string) => {
                            const normalized = sport.toLowerCase();
                            if(normalized.includes('basket')) return '🏀';
                            if(normalized.includes('golf')) return '⛳';
                            if(normalized.includes('cricket')) return '🏏';
                            if(normalized.includes('tennis')) return '🎾';
                            if(normalized.includes('badminton')) return '🏸';
                            return '⚽';
                          };

                          return out.map(row => (
                            <View key={row.sport} style={{marginBottom:6}}>
                              <View style={{flexDirection:'row', alignItems:'center', gap:8}}>
                                <Text style={{fontSize:18}}>{getSportIcon(row.sport)}</Text>
                                <Text style={{fontSize:11, color:'#e1f5fe', textTransform:'capitalize'}}>{row.sport}:</Text>
                                {row.units && row.units.length>0 ? (
                                  <View style={{flexDirection:'row', gap:6, flexWrap:'wrap'}}>
                                    {row.units.map((u:any)=> {
                                      const isClosed = u.status === 'closed';
                                      const isPriced = u.status === 'priced' && u.price;
                                      const bgColor = isClosed ? '#c62828' : isPriced ? '#2e7d32' : '#10293d';
                                      const label = isClosed ? 'Closed' : isPriced ? `₹${u.price}` : 'Open';
                                      return (
                                        <View key={u.id} style={{backgroundColor:bgColor, paddingHorizontal:8, paddingVertical:4, borderRadius:6, borderWidth:1, borderColor:'#275372'}}>
                                          <Text style={{fontSize:11, color:'#fff', fontWeight:'700'}}>{u.name}: {label}</Text>
                                        </View>
                                      );
                                    })}
                                  </View>
                                ) : (
                                  <Text style={{fontSize:11, fontWeight:'600', color:'#90caf9'}}>No slots</Text>
                                )}
                              </View>
                            </View>
                          ));
                        })()}
                      </View>
                    );

                    if(typeof document !== 'undefined' && ReactDOM && ReactDOM.createPortal) {
                      return ReactDOM.createPortal(
                        <div ref={popupRef} style={{position:'fixed', right:20, bottom:80, zIndex:9999}}>
                          {popupInner}
                        </div>,
                        document.body
                      );
                    }
                    return popupInner;
                  })()}
                </View>
              );
            }
            // Default: existing MiniPitch rendering (editable)
            return (
              <TouchableOpacity
                key={halfIdx}
                disabled={isLocked}
                onPress={()=> p.toggleCustomHour(halfIdx)}
                style={{
                  backgroundColor:'transparent',
                  padding:4,
                  justifyContent:'flex-start',
                  alignItems:'center',
                  borderWidth: isSelected ? 2 : 1,
                  borderColor: isSelected ? '#64b5f6' : '#1d3c56',
                  opacity: isLocked ? 0.35 : 1,
                  position:'relative'
                }}
              >
                <MiniPitch width={72} height={48} dim={!isSelected && slot?.status!=='priced'} overlayColor={overlay} sportType={p.sportType} />
                <View style={{marginTop:4, backgroundColor:'#0d2233', paddingHorizontal:6, paddingVertical:2, borderRadius:6}}>
                  <Text style={{fontSize:10, fontWeight:'600', color:'#fff', textDecorationLine: isLocked ? 'line-through' : 'none'}}>{timeLabel}</Text>
                </View>
                {badgeType==='closed' && (
                  <View style={{position:'absolute', top:4, right:4, paddingHorizontal:6, paddingVertical:2, borderRadius:6, ...badgeStyle}}>
                    <Text style={{fontSize:9, fontWeight:'700', color:'#fff'}}>Closed</Text>
                  </View>
                )}
                {badgeType==='price' && p.splitActive && (
                  <>
                    <TouchableOpacity
                      onPress={(e)=> { e.stopPropagation(); setInfoIdx(prev=> prev===halfIdx? undefined : halfIdx); }}
                      style={{position:'absolute', top:4, right:4, width:20, height:20, borderRadius:10, backgroundColor:'#1976d2', alignItems:'center', justifyContent:'center'}}
                    >
                      <Text style={{color:'#fff', fontWeight:'800', fontSize:12}}>i</Text>
                    </TouchableOpacity>
                    {infoIdx===halfIdx && (
                      <View style={{position:'absolute', top:26, right:4, backgroundColor:'#10293d', borderRadius:8, paddingVertical:6, paddingHorizontal:8, borderWidth:1, borderColor:'#275372', minWidth:120, zIndex:1000}}>
                        <Text style={{color:'#e1f5fe', fontSize:11, fontWeight:'700'}}>
                          Half: <Text style={{fontWeight:'800'}}>₹{(slot as any)?.priceHalf || '-'}</Text>
                        </Text>
                        <Text style={{color:'#e1f5fe', fontSize:11, fontWeight:'700', marginTop:2}}>
                          Full: <Text style={{fontWeight:'800'}}>₹{(slot as any)?.priceFull || '-'}</Text>
                        </Text>
                      </View>
                    )}
                  </>
                )}
                {badgeType==='price' && !p.splitActive && (() => {
                  // Display price badges like Today mode
                  const weekdayPrice = (slot as any)?.weekdayPrice;
                  const weekendPrice = (slot as any)?.weekendPrice;
                  const hasBothPrices = weekdayPrice && weekendPrice;
                  
                  // If both prices exist, show info button
                  if(hasBothPrices){
                    return (
                      <>
                        <TouchableOpacity
                          onPress={(e)=> { e.stopPropagation(); setInfoIdx(prev=> prev===halfIdx? undefined : halfIdx); }}
                          style={{position:'absolute', top:4, right:4, width:20, height:20, borderRadius:10, backgroundColor:'#1976d2', alignItems:'center', justifyContent:'center'}}
                        >
                          <Text style={{color:'#fff', fontWeight:'800', fontSize:12}}>i</Text>
                        </TouchableOpacity>
                        {infoIdx===halfIdx && (
                          <View style={{position:'absolute', top:26, right:4, backgroundColor:'#10293d', borderRadius:8, paddingVertical:6, paddingHorizontal:8, borderWidth:1, borderColor:'#275372', minWidth:100, zIndex:1000}}>
                            <Text style={{color:'#e1f5fe', fontSize:11, fontWeight:'700'}}>
                              Weekday: <Text style={{fontWeight:'800'}}>₹{weekdayPrice}</Text>
                            </Text>
                            <Text style={{color:'#e1f5fe', fontSize:11, fontWeight:'700', marginTop:2}}>
                              Weekend: <Text style={{fontWeight:'800'}}>₹{weekendPrice}</Text>
                            </Text>
                          </View>
                        )}
                      </>
                    );
                  }
                  
                  // Single price badge (like Today mode)
                  const displayPrice = weekdayPrice || weekendPrice || badgeValue;
                  return (
                    <View style={{position:'absolute', top:4, right:4, paddingHorizontal:6, paddingVertical:2, borderRadius:6, backgroundColor:'#0d47a1'}}>
                      <Text style={{fontSize:9, fontWeight:'700', color:'#fff'}}>₹{displayPrice}</Text>
                    </View>
                  );
                })()}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
      <View style={{flexDirection:'row', flexWrap:'wrap', gap:8, marginTop:12}}>
        <TouchableOpacity style={{paddingHorizontal:14,paddingVertical:8,backgroundColor:'#f5f5f5',borderRadius:6,borderWidth:1,borderColor:'#e0e0e0'}} onPress={()=> p.applyHourPreset('all')}><Text style={{fontSize:11,fontWeight:'600',color:'#424242'}}>Select All</Text></TouchableOpacity>
        <TouchableOpacity style={{paddingHorizontal:14,paddingVertical:8,backgroundColor:'#f5f5f5',borderRadius:6,borderWidth:1,borderColor:'#e0e0e0'}} onPress={()=> p.applyHourPreset('peak')}><Text style={{fontSize:11,fontWeight:'600',color:'#424242'}}>Peak 6-10 PM</Text></TouchableOpacity>
        <TouchableOpacity style={{paddingHorizontal:14,paddingVertical:8,backgroundColor:'#f5f5f5',borderRadius:6,borderWidth:1,borderColor:'#e0e0e0'}} onPress={()=> p.applyHourPreset('morning')}><Text style={{fontSize:11,fontWeight:'600',color:'#424242'}}>Morning 6-10 AM</Text></TouchableOpacity>
        <TouchableOpacity style={{paddingHorizontal:14,paddingVertical:8,backgroundColor:'#f5f5f5',borderRadius:6,borderWidth:1,borderColor:'#e0e0e0'}} onPress={()=> p.applyHourPreset('offpeak')}><Text style={{fontSize:11,fontWeight:'600',color:'#424242'}}>Off-peak</Text></TouchableOpacity>
      </View>
      
      {/* Range Selection List */}
      {showRangeList && (
        <View style={{backgroundColor:'#10293d', borderColor:'#275372', borderWidth:1, borderRadius:8, padding:12, marginBottom:16}}>
          <Text style={{fontSize:13, fontWeight:'700', color:'#e1f5fe', marginBottom:12}}>Select Range to Edit</Text>
          {(() => {
            const rulesToShow = p.customStaged.length > 0 ? p.customStaged : p.existingRules;
            
            if(rulesToShow.length === 0) {
              return <Text style={{fontSize:11, color:'#90a4ae', fontStyle:'italic'}}>No existing ranges found. Create a new range first.</Text>;
            }
            
            // Group rules by date range
            const rangeGroups: Record<string, any[]> = {};
            rulesToShow.forEach((rule: any) => {
              const key = `${rule.date_start}|${rule.date_end}`;
              if(!rangeGroups[key]) rangeGroups[key] = [];
              rangeGroups[key].push(rule);
            });
            
            return Object.entries(rangeGroups).map(([key, rules]) => {
              const [dateStart, dateEnd] = key.split('|');
              const startDate = new Date(dateStart).toLocaleDateString();
              const endDate = new Date(dateEnd).toLocaleDateString();
              
              // Count weekday and weekend rules
              const weekdayRules = rules.filter(r => r.days?.some((d:number) => d >= 1 && d <= 5));
              const weekendRules = rules.filter(r => r.days?.some((d:number) => d === 6 || d === 7));
              
              return (
                <View key={key} style={{backgroundColor:'#17364d', borderColor:'#275372', borderWidth:1, borderRadius:6, padding:10, marginBottom:8}}>
                  <Text style={{fontSize:12, fontWeight:'600', color:'#e1f5fe'}}>{startDate} - {endDate}</Text>
                  {weekdayRules.length > 0 && (
                    <Text style={{fontSize:10, color:'#90caf9', marginTop:4}}>
                      Weekdays: {weekdayRules.length} rule{weekdayRules.length > 1 ? 's' : ''}
                    </Text>
                  )}
                  {weekendRules.length > 0 && (
                    <Text style={{fontSize:10, color:'#81c784', marginTop:2}}>
                      Weekend: {weekendRules.length} rule{weekendRules.length > 1 ? 's' : ''}
                    </Text>
                  )}
                  <View style={{flexDirection:'row', gap:8, marginTop:8}}>
                    <TouchableOpacity
                      onPress={() => openEditModal(dateStart, dateEnd, rules)}
                      style={{flex:1, paddingVertical:6, backgroundColor:'#1976d2', borderRadius:4, alignItems:'center'}}
                    >
                      <Text style={{fontSize:11, fontWeight:'600', color:'#fff'}}>Edit Range</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        const isActive = activeRangeKey === key;
                        setActiveRangeKey(isActive ? null : key);
                      }}
                      style={{paddingHorizontal:12, paddingVertical:6, backgroundColor: activeRangeKey === key ? '#1565c0' : '#2e7d32', borderRadius:4}}
                    >
                      <Text style={{fontSize:11, fontWeight:'600', color:'#fff'}}>
                        {activeRangeKey === key ? '✓ Showing' : 'Show in Slots'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            });
          })()}
        </View>
      )}
      
      {/* Edit Modal */}
      {showEditModal && editingRange && (
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.85)',
          zIndex: 9999,
          padding: 20
        }}>
          <View style={{
            backgroundColor: '#0a1929',
            borderRadius: 12,
            padding: 20,
            maxHeight: '90%',
            borderWidth: 2,
            borderColor: '#275372'
          }}>
            {/* Close button */}
            <TouchableOpacity
              onPress={() => {
                setShowEditModal(false);
                setModalStagedRules([]);
                setModalShowWeekdaysSlider(false);
                setModalShowWeekendSlider(false);
              }}
              style={{
                position: 'absolute',
                top: 10,
                right: 10,
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: '#c62828',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 10000
              }}
            >
              <Text style={{color: '#fff', fontSize: 18, fontWeight: '700'}}>✕</Text>
            </TouchableOpacity>
            
            <Text style={{fontSize: 16, fontWeight: '700', color: '#e1f5fe', marginBottom: 16}}>Edit Range</Text>
            
            {/* Date Range Inputs */}
            <View style={{marginBottom:16}}>
              <DateInputs 
                styles={{}} 
                startDate={modalStartDate} 
                endDate={modalEndDate} 
                setStartDate={setModalStartDate} 
                setEndDate={setModalEndDate} 
                customExclusions={''} 
                setCustomExclusions={()=>{}} 
              />
            </View>
            
            {/* Range Pricing Section */}
            <View style={{marginTop:12, marginBottom:12, backgroundColor:'#10293d', borderColor:'#275372', borderWidth:1, borderRadius:8, padding:10}}>
              <Text style={{fontSize:12, fontWeight:'700', color:'#e1f5fe', marginBottom:8}}>Range Pricing</Text>
              <Text style={{fontSize:11, color:'#bcd3e6', marginBottom:8}}>Configure pricing for weekdays and weekend.</Text>
              
              {/* Weekdays/Weekend buttons */}
              <View style={{flexDirection:'row', gap:8, marginTop:8}}>
                <TouchableOpacity 
                  onPress={()=> setModalShowWeekdaysSlider(!modalShowWeekdaysSlider)} 
                  style={{flex:1, paddingHorizontal:16, paddingVertical:12, backgroundColor:modalShowWeekdaysSlider?'#1565c0':'#1976d2', borderRadius:6, alignItems:'center'}}
                >
                  <Text style={{color:'#fff', fontWeight:'700', fontSize:13}}>{modalShowWeekdaysSlider ? '✓' : '⏰'} Weekdays</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  onPress={()=> setModalShowWeekendSlider(!modalShowWeekendSlider)} 
                  style={{flex:1, paddingHorizontal:16, paddingVertical:12, backgroundColor:modalShowWeekendSlider?'#1b5e20':'#2e7d32', borderRadius:6, alignItems:'center'}}
                >
                  <Text style={{color:'#fff', fontWeight:'700', fontSize:13}}>{modalShowWeekendSlider ? '✓' : '⏰'} Weekend</Text>
                </TouchableOpacity>
              </View>
              
              {/* Weekdays Time Range Slider */}
              {modalShowWeekdaysSlider && (
                <TimeRangeSlider
                  type="weekdays"
                  existingRanges={getExistingRangesForEdit(modalStartDate, modalEndDate, 'weekdays')}
                  onSave={(ranges, showInTimeline) => {
                    console.log('Modal Weekdays ranges:', ranges, 'showInTimeline:', showInTimeline);
                    processModalTimeRanges(ranges, 'weekdays', showInTimeline);
                    setModalShowWeekdaysSlider(false);
                  }}
                  onClose={() => setModalShowWeekdaysSlider(false)}
                />
              )}
              
              {/* Weekend Time Range Slider */}
              {modalShowWeekendSlider && (
                <TimeRangeSlider
                  type="weekend"
                  existingRanges={getExistingRangesForEdit(modalStartDate, modalEndDate, 'weekend')}
                  onSave={(ranges, showInTimeline) => {
                    console.log('Modal Weekend ranges:', ranges, 'showInTimeline:', showInTimeline);
                    processModalTimeRanges(ranges, 'weekend', showInTimeline);
                    setModalShowWeekendSlider(false);
                  }}
                  onClose={() => setModalShowWeekendSlider(false)}
                />
              )}
            </View>
            
            {/* Week Summary */}
            {modalStagedRules.length > 0 && (
              <View style={{backgroundColor:'#10293d', borderColor:'#275372', borderWidth:1, borderRadius:8, padding:12, marginBottom:16}}>
                <Text style={{fontSize:12, fontWeight:'700', color:'#e1f5fe', marginBottom:8}}>Summary</Text>
                <Text style={{fontSize:11, color:'#bcd3e6', marginBottom:6}}>
                  Date Range: {modalStartDate} to {modalEndDate}
                </Text>
                <View style={{flexDirection:'row', marginTop:8}}>
                  {(() => {
                    const weekdayRules = modalStagedRules.filter(r => r.days.some((d:number) => d >= 1 && d <= 5));
                    const weekendRules = modalStagedRules.filter(r => r.days.some((d:number) => d === 6 || d === 7));
                    
                    return (
                      <>
                        {weekdayRules.length > 0 && (
                          <View style={{flex:1, marginRight:8}}>
                            <Text style={{fontSize:11, fontWeight:'600', color:'#90caf9', marginBottom:4}}>Weekdays (Mon-Fri)</Text>
                            {weekdayRules.map((rule:any) => {
                              const summary = formatRulePreview(rule);
                              return (
                                <Text key={rule.id} style={{fontSize:10, color:'#bcd3e6', marginBottom:2}}>
                                  {summary}
                                </Text>
                              );
                            })}
                          </View>
                        )}
                        {weekendRules.length > 0 && (
                          <View style={{flex:1}}>
                            <Text style={{fontSize:11, fontWeight:'600', color:'#ffb74d', marginBottom:4}}>Weekend (Sat-Sun)</Text>
                            {weekendRules.map((rule:any) => {
                              const summary = formatRulePreview(rule);
                              return (
                                <Text key={rule.id} style={{fontSize:10, color:'#bcd3e6', marginBottom:2}}>
                                  {summary}
                                </Text>
                              );
                            })}
                          </View>
                        )}
                      </>
                    );
                  })()}
                </View>
              </View>
            )}
            
            {/* Save Button */}
            <TouchableOpacity 
              onPress={saveEditedRange}
              style={{
                paddingVertical:12, 
                backgroundColor:'#1976d2', 
                borderRadius:8, 
                alignItems:'center',
                marginTop:8
              }}
            >
              <Text style={{fontSize:14, fontWeight:'700', color:'#fff'}}>Save Changes</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      
      {/* Duplicate Range Warning Modal */}
      {showDuplicateWarning && (
        <View style={{backgroundColor:'#fff3cd', borderColor:'#ffc107', borderWidth:2, borderRadius:8, padding:12, marginBottom:16}}>
          <Text style={{fontSize:13, fontWeight:'700', color:'#856404', marginBottom:6}}>⚠️ Duplicate Range Detected</Text>
          <Text style={{fontSize:11, color:'#856404', marginBottom:8}}>A range with these dates already exists. Please choose different dates or edit the existing range.</Text>
          <TouchableOpacity onPress={()=> setShowDuplicateWarning(false)} style={{paddingHorizontal:12, paddingVertical:6, backgroundColor:'#856404', borderRadius:6, alignSelf:'flex-start'}}>
            <Text style={{fontSize:11, fontWeight:'600', color:'#fff'}}>Close</Text>
          </TouchableOpacity>
        </View>
      )}
      
      {/* Range Pricing: only show when rangeMode is 'create' */}
      {rangeMode === 'create' && (
      <>
      {/* Date Range Inputs - inside create mode */}
      <View style={{marginBottom:16}}>
        <DateInputs 
          styles={{}} 
          startDate={p.startDate} 
          endDate={p.endDate} 
          setStartDate={p.setStartDate} 
          setEndDate={p.setEndDate} 
          customExclusions={p.customExclusions} 
          setCustomExclusions={p.setCustomExclusions} 
        />
      </View>
      <View style={{marginTop:12, marginBottom:12, backgroundColor:'#10293d', borderColor:'#275372', borderWidth:1, borderRadius:8, padding:10}}>
        <Text style={{fontSize:12, fontWeight:'700', color:'#e1f5fe', marginBottom:8}}>Range Pricing</Text>
        <Text style={{fontSize:11, color:'#bcd3e6', marginBottom:8}}>Select date range first, then choose Weekdays or Weekend to configure pricing.</Text>
        
        {/* Show Weekdays/Weekend buttons only after date range is selected */}
        {p.startDate && p.endDate ? (
          <View style={{flexDirection:'row', gap:8, marginTop:8}}>
            <TouchableOpacity 
              onPress={()=> setShowWeekdaysSlider(!showWeekdaysSlider)} 
              style={{flex:1, paddingHorizontal:16, paddingVertical:12, backgroundColor:showWeekdaysSlider?'#1565c0':'#1976d2', borderRadius:6, alignItems:'center'}}
            >
              <Text style={{color:'#fff', fontWeight:'700', fontSize:13}}>{showWeekdaysSlider ? '✓' : '⏰'} Weekdays</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              onPress={()=> setShowWeekendSlider(!showWeekendSlider)} 
              style={{flex:1, paddingHorizontal:16, paddingVertical:12, backgroundColor:showWeekendSlider?'#1b5e20':'#2e7d32', borderRadius:6, alignItems:'center'}}
            >
              <Text style={{color:'#fff', fontWeight:'700', fontSize:13}}>{showWeekendSlider ? '✓' : '⏰'} Weekend</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <Text style={{fontSize:11, color:'#ffa726', fontStyle:'italic', marginTop:8}}>
            ⚠️ Please select Start and End date above to enable Weekdays/Weekend pricing
          </Text>
        )}
        
        {/* Weekdays Time Range Slider */}
        {showWeekdaysSlider && (
          <TimeRangeSlider
            type="weekdays"
            existingRanges={p.startDate && p.endDate ? getExistingRangesForEdit(p.startDate, p.endDate, 'weekdays') : []}
            onSave={(ranges, showInTimeline) => {
              console.log('Weekdays ranges:', ranges, 'showInTimeline:', showInTimeline);
              processTimeRanges(ranges, 'weekdays', showInTimeline);
              setShowWeekdaysSlider(false);
            }}
            onClose={() => setShowWeekdaysSlider(false)}
          />
        )}
        
        {/* Weekend Time Range Slider */}
        {showWeekendSlider && (
          <TimeRangeSlider
            type="weekend"
            existingRanges={p.startDate && p.endDate ? getExistingRangesForEdit(p.startDate, p.endDate, 'weekend') : []}
            onSave={(ranges, showInTimeline) => {
              console.log('Weekend ranges:', ranges, 'showInTimeline:', showInTimeline);
              processTimeRanges(ranges, 'weekend', showInTimeline);
              setShowWeekendSlider(false);
            }}
            onClose={() => setShowWeekendSlider(false)}
          />
        )}
      </View>
      </>
      )}
      {/* Slot Status Counters - only show in create mode */}
      {rangeMode === 'create' && (
      <View style={{flexDirection:'row', flexWrap:'wrap', gap:8, marginBottom:16}}>
        <View style={{backgroundColor:'#17364d', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:12, paddingVertical:6}}>
          <Text style={{fontSize:11, fontWeight:'600', color:'#dce9f3'}}>Open Slots: {openSlots}</Text>
        </View>
        <View style={{backgroundColor:'#17364d', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:12, paddingVertical:6}}>
          <Text style={{fontSize:11, fontWeight:'600', color:'#dce9f3'}}>Closed Slots: {closedSlots}</Text>
        </View>
        <View style={{backgroundColor:'#17364d', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:12, paddingVertical:6}}>
          <Text style={{fontSize:11, fontWeight:'600', color:'#dce9f3'}}>Priced Slots: {pricedSlots}</Text>
        </View>
      </View>
      )}
      
      {/* Point 5: Base Price removed from Custom mode */}
      
      {/* Week Summary */}
      {p.startDate && p.endDate && p.customStaged.length > 0 && (
        <View style={{backgroundColor:'#10293d', borderColor:'#275372', borderWidth:1, borderRadius:8, padding:12, marginBottom:16}}>
          <Text style={{fontSize:12, fontWeight:'700', color:'#e1f5fe', marginBottom:8}}>Week Summary</Text>
          <Text style={{fontSize:11, color:'#bcd3e6', marginBottom:6}}>
            Date Range: {p.startDate} to {p.endDate}
          </Text>
          {p.customStaged.length > 1 && (
            <Text style={{fontSize:10, color:'#ffa726', marginBottom:4, fontStyle:'italic'}}>
              ⚠️ Later rules override earlier ones for same hours
            </Text>
          )}
          <View style={{flexDirection:'row', marginTop:8}}>
            {(() => {
              const weekdayRules = p.customStaged.filter(r => r.days.some((d:number) => d >= 1 && d <= 5));
              const weekendRules = p.customStaged.filter(r => r.days.some((d:number) => d === 6 || d === 7));
              
              if (weekdayRules.length === 0 && weekendRules.length === 0) {
                return <Text style={{fontSize:11, color:'#90a4ae'}}>No rules staged yet</Text>;
              }
              
              return (
                <>
                  {weekdayRules.length > 0 && (
                    <View style={{flex:1, marginRight:8}}>
                      <Text style={{fontSize:11, fontWeight:'600', color:'#90caf9', marginBottom:4}}>Weekdays (Mon-Fri)</Text>
                      {weekdayRules.map((rule:any) => {
                        const summary = formatRulePreview(rule);
                        return (
                          <Text key={rule.id} style={{fontSize:10, color:'#bcd3e6', marginBottom:2}}>
                            {summary}
                          </Text>
                        );
                      })}
                    </View>
                  )}
                  {weekendRules.length > 0 && (
                    <View style={{flex:1}}>
                      <Text style={{fontSize:11, fontWeight:'600', color:'#ffb74d', marginBottom:4}}>Weekend (Sat-Sun)</Text>
                      {weekendRules.map((rule:any) => {
                        const summary = formatRulePreview(rule);
                        return (
                          <Text key={rule.id} style={{fontSize:10, color:'#bcd3e6', marginBottom:2}}>
                            {summary}
                          </Text>
                        );
                      })}
                    </View>
                  )}
                </>
              );
            })()}
          </View>
        </View>
      )}
      
      {/* Days section removed - Apply Weekdays/Weekend buttons handle day selection automatically */}
      
      {/* Editor panel - only shown in create mode when hours are selected */}
      {rangeMode === 'create' && p.customHours.length > 0 && (
        <View style={{backgroundColor:'#17364d', borderColor:'#275372', borderWidth:1, borderRadius:8, padding:12, marginTop:16}}>
          <View style={{flexDirection:'row', gap:8, marginBottom:10}}>
            <TouchableOpacity 
              onPress={()=> p.setCustomAction('PRICE')} 
              style={[
                {paddingHorizontal:14, paddingVertical:8, borderRadius:6, borderWidth:1},
                p.customAction==='PRICE' ? {backgroundColor:'#1976d2', borderColor:'#1976d2'} : {backgroundColor:'#17364d', borderColor:'#275372'}
              ]}
            >
              <Text style={{fontSize:11, fontWeight:'600', color:'#e1f5fe'}}>Price</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              onPress={()=> p.setCustomAction('CLOSE')} 
              style={[
                {paddingHorizontal:14, paddingVertical:8, borderRadius:6, borderWidth:1},
                p.customAction==='CLOSE' ? {backgroundColor:'#1976d2', borderColor:'#1976d2'} : {backgroundColor:'#17364d', borderColor:'#275372'}
              ]}
            >
              <Text style={{fontSize:11, fontWeight:'600', color:'#e1f5fe'}}>Close</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              onPress={()=> p.setCustomAction('OPEN')} 
              style={[
                {paddingHorizontal:14, paddingVertical:8, borderRadius:6, borderWidth:1},
                p.customAction==='OPEN' ? {backgroundColor:'#1976d2', borderColor:'#1976d2'} : {backgroundColor:'#17364d', borderColor:'#275372'}
              ]}
            >
              <Text style={{fontSize:11, fontWeight:'600', color:'#e1f5fe'}}>Open</Text>
            </TouchableOpacity>
          </View>
          
          {p.customAction==='PRICE' && (
            p.splitActive ? (
              <View style={{flexDirection:'row', gap:8, width:'100%', marginTop:8}}>
                <TextInput
                  placeholder="₹ Half Price"
                  placeholderTextColor='#5d7b91'
                  value={p.customPriceHalf || ''}
                  onChangeText={(v)=> p.setCustomPriceHalf && p.setCustomPriceHalf(v)}
                  keyboardType='numeric'
                  style={{flex:1, backgroundColor:'#10293d', color:'#e1f5fe', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:10, paddingVertical:8}}
                />
                <TextInput
                  placeholder="₹ Full Price"
                  placeholderTextColor='#5d7b91'
                  value={p.customPriceFull || ''}
                  onChangeText={(v)=> p.setCustomPriceFull && p.setCustomPriceFull(v)}
                  keyboardType='numeric'
                  style={{flex:1, backgroundColor:'#10293d', color:'#e1f5fe', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:10, paddingVertical:8}}
                />
              </View>
            ) : (
              <TextInput 
                placeholder='₹ Price'
                placeholderTextColor='#5d7b91'
                value={p.customPrice} 
                onChangeText={p.setCustomPrice} 
                keyboardType='numeric'
                style={{marginTop:8, backgroundColor:'#10293d', color:'#e1f5fe', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:10, paddingVertical:8}}
              />
            )
          )}
          
          <View style={{flexDirection:'row', gap:10, marginTop:10}}>
            <TouchableOpacity 
              onPress={p.stageCustomRule}
              style={{flex:1, paddingHorizontal:14, paddingVertical:10, backgroundColor:'#1976d2', borderRadius:6, alignItems:'center'}}
            >
              <Text style={{fontSize:12, fontWeight:'600', color:'#fff'}}>{p.editingRuleId? 'Update':'Stage'}</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              onPress={()=> {
                p.setCustomHours([]);
                p.setCustomAction(undefined);
                p.setCustomPrice('');
                if(p.setCustomPriceHalf) p.setCustomPriceHalf('');
                if(p.setCustomPriceFull) p.setCustomPriceFull('');
              }}
              style={{flex:1, paddingHorizontal:14, paddingVertical:10, backgroundColor:'#455a64', borderRadius:6, alignItems:'center'}}
            >
              <Text style={{fontSize:12, fontWeight:'600', color:'#fff'}}>Cancel</Text>
            </TouchableOpacity>
          </View>
          
          <Text style={{fontSize:11, color:'#bcd3e6', marginTop:8}}>
            Selected: {p.customHours.length} slot{p.customHours.length !== 1 ? 's' : ''}
          </Text>
        </View>
      )}
      
      {!!p.editingRuleId && (
        <View style={{marginTop:10, padding:10, backgroundColor:'#fff3e0', borderRadius:10, borderWidth:1, borderColor:'#ffe0b2'}}>
          <Text style={{fontSize:12, fontWeight:'700', color:'#e65100'}}>Editing {p.editingRuleId.startsWith('csr')? 'staged' : 'saved'} rule</Text>
          <Text style={{fontSize:10, marginTop:4, color:'#6d4c41'}}>Adjust any fields then press Update Rule, or Cancel.</Text>
          <View style={{flexDirection:'row', gap:8, marginTop:8}}>
            <TouchableOpacity onPress={p.cancelEdit} style={[p.styles.modeBtnSmall,{backgroundColor:'#b0bec5', borderColor:'#90a4ae'}]}><Text style={p.styles.modeBtnSmallText}>Cancel</Text></TouchableOpacity>
            <TouchableOpacity onPress={p.deleteEditingRule} style={[p.styles.modeBtnSmall,{backgroundColor:'#d32f2f', borderColor:'#d32f2f'}]}><Text style={[p.styles.modeBtnSmallText,{color:'#fff'}]}>Delete</Text></TouchableOpacity>
          </View>
        </View>
      )}
      
      {/* Show/Hide Rules Toggle */}
      <View style={{flexDirection:'row', marginTop:16, gap:10}}>
        <TouchableOpacity 
          style={[
            {flex:1, paddingHorizontal:14, paddingVertical:10, borderRadius:6, borderWidth:1, alignItems:'center'},
            p.showCustomRules ? {backgroundColor:'#1976d2', borderColor:'#1976d2'} : {backgroundColor:'#17364d', borderColor:'#275372'}
          ]} 
          onPress={()=> p.setShowCustomRules(s=> !s)}
        >
          <Text style={{fontSize:12, fontWeight:'600', color:'#e1f5fe'}}>
            {p.showCustomRules? 'Hide Rules':'Show Rules'} ({p.customStaged.length + p.existingRules.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={{paddingHorizontal:14, paddingVertical:10, borderRadius:6, borderWidth:1, alignItems:'center', backgroundColor:'#c62828', borderColor:'#b71c1c', justifyContent:'center'}}
          onPress={()=> {
            try {
              if(p.resetCustomRules){
                // Delegate to parent handler which manages confirmation and server deletes
                p.resetCustomRules();
                return;
              }
              // Fallback: clear staged rules locally (confirm on native)
              if(Platform.OS==='web'){
                if(p.setCustomStaged) p.setCustomStaged([]);
                if(p.setSelectedExisting) p.setSelectedExisting([]);
                if(p.setSelectMode) p.setSelectMode(false);
              } else {
                Alert.alert(
                  'Reset custom rules',
                  'This will clear all staged rules. Do you want to continue?',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Reset', style: 'destructive', onPress: ()=> {
                      if(p.setCustomStaged) p.setCustomStaged([]);
                      if(p.setSelectedExisting) p.setSelectedExisting([]);
                      if(p.setSelectMode) p.setSelectMode(false);
                    } }
                  ]
                );
              }
            } catch(err) { console.error('Reset custom rules error', err); }
          }}
        >
          <Text style={{fontSize:12, fontWeight:'600', color:'#fff'}}>Reset</Text>
        </TouchableOpacity>
      </View>
      
      {p.showCustomRules && (
        <>
          {p.customStaged.length>0 && (
            <View style={{marginTop:16}}>
              <Text style={{fontWeight:'700', fontSize:13}}>Staged Rules ({p.customStaged.length})</Text>
              {p.customStaged.map(r=> (
                <View key={r.id} style={{marginTop:6, backgroundColor:'#fafafa', padding:10, borderRadius:10, borderWidth:2, borderColor: p.focusRuleId===r.id? '#ff9800' :'#e0e0e0'}}>
                  <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'flex-start'}}>
                    <Text style={{flex:1, fontSize:12, fontWeight:'600'}}>{p.formatRulePreview(r)}</Text>
                    <View style={{flexDirection:'row', marginLeft:8, gap:6}}>
                      <TouchableOpacity onPress={()=> p.editStaged(r.id)}><Text style={{color:'#1976d2', fontSize:12, fontWeight:'700'}}>Edit</Text></TouchableOpacity>
                      <TouchableOpacity onPress={()=> p.removeStaged(r.id)}><Text style={{color:'#d32f2f', fontSize:12, fontWeight:'700'}}>✕</Text></TouchableOpacity>
                    </View>
                  </View>
                  {!!(r.exclusions && r.exclusions.length) && (
                    <Text style={{marginTop:4, fontSize:10, color:'#b26a00'}}>Exclusions: {r.exclusions.join(', ')}</Text>
                  )}
                </View>
              ))}
            </View>
          )}
          {p.existingRules.length>0 && (
            <View style={{marginTop:20}}>
              <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
                <Text style={{fontWeight:'700', fontSize:13}}>Existing Rules</Text>
                {!p.selectMode && (
                  <TouchableOpacity onPress={()=> { p.setSelectMode(true); p.setSelectedExisting([]); }} style={[p.styles.modeBtnSmall,{paddingHorizontal:10}]}><Text style={p.styles.modeBtnSmallText}>Select</Text></TouchableOpacity>
                )}
                {p.selectMode && (
                  <View style={{flexDirection:'row', gap:8}}>
                    <TouchableOpacity onPress={()=> {
                      if(p.selectedExisting.length===p.existingRules.length){ p.setSelectedExisting([]); } else { p.setSelectedExisting(p.existingRules.map((r:any)=> r._id)); }
                    }} style={[p.styles.modeBtnSmall,{backgroundColor:'#0288d1', borderColor:'#0277bd'}]}><Text style={[p.styles.modeBtnSmallText,{color:'#fff'}]}>{p.selectedExisting.length===p.existingRules.length? 'Unselect All':'Select All'}</Text></TouchableOpacity>
                    <TouchableOpacity disabled={p.selectedExisting.length===0 || p.bulkDeleting} onPress={p.deleteSelectedExisting} style={([p.styles.modeBtnSmall, {backgroundColor:'#d32f2f', borderColor:'#d32f2f'}, (p.selectedExisting.length===0 || p.bulkDeleting) && {opacity:0.5}]).filter(Boolean)}><Text style={[p.styles.modeBtnSmallText,{color:'#fff'}]}>{p.bulkDeleting? 'Deleting...' : `Delete (${p.selectedExisting.length})`}</Text></TouchableOpacity>
                    <TouchableOpacity onPress={()=> { p.setSelectMode(false); p.setSelectedExisting([]); }} style={[p.styles.modeBtnSmall,{backgroundColor:'#b0bec5', borderColor:'#90a4ae'}]}><Text style={p.styles.modeBtnSmallText}>Cancel</Text></TouchableOpacity>
                  </View>
                )}
              </View>
              {p.existingRules.slice(0,10).map((er:any)=> {
                const expanded = p.expandedRules.includes(er._id);
                const selected = p.selectedExisting.includes(er._id);
                return (
                  <View key={er._id} id={`rule-${er._id}`} style={{marginTop:6, backgroundColor: selected? '#ffe0b2':'#eef4fa', padding:8, borderRadius:8, borderWidth:2, borderColor: selected? '#fb8c00' : (p.focusRuleId===er._id? '#ff9800':'#d0e1f0')}}>
                    <TouchableOpacity onPress={()=> p.selectMode? p.toggleSelectExisting(er._id): p.toggleExpandRule(er._id)} style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
                      <Text style={{flex:1, fontSize:11, fontWeight:'600'}}>{er.action} {er.price? '₹'+er.price:''} {er.date_start?.slice(0,10)}→{er.date_end?.slice(0,10)}</Text>
                      {p.selectMode ? (
                        <Text style={{fontSize:11, fontWeight:'700', color:selected? '#e65100':'#1976d2'}}>{selected? '✓':'Pick'}</Text>
                      ): (
                        <Text style={{fontSize:11, color:'#1976d2'}}>{expanded? 'Hide':'Info'}</Text>
                      )}
                    </TouchableOpacity>
                    {expanded && (
                      <View style={{marginTop:6}}>
                        <Text style={{fontSize:11}}>{p.describeRule(er)}</Text>
                        {er.exclusions?.length? <Text style={{fontSize:10, marginTop:2, color:'#b26a00'}}>Exclusions: {er.exclusions.map((d:string)=> d.slice(0,10)).join(', ')}</Text>: null}
                        <View style={{flexDirection:'row', gap:10, marginTop:8}}>
                          {!p.selectMode && (
                            <>
                              <TouchableOpacity onPress={()=> p.loadExistingRule(er)} style={[p.styles.modeBtnSmall,{backgroundColor:'#455a64', borderColor:'#455a64'}]}><Text style={[p.styles.modeBtnSmallText,{color:'#fff'}]}>Edit</Text></TouchableOpacity>
                              <TouchableOpacity onPress={()=> p.deleteSingleRule(er._id)} style={[p.styles.modeBtnSmall,{backgroundColor:'#c62828', borderColor:'#b71c1c'}]}><Text style={[p.styles.modeBtnSmallText,{color:'#fff'}]}>Delete</Text></TouchableOpacity>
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
      {p.customStaged.length===0 && (
        <Text style={{marginTop:12, fontSize:11, color:'#555'}}>Stage at least one rule to enable Save.</Text>
      )}
      {!!p.customSuccess && <Text style={{marginTop:10, fontSize:11, color:'#2e7d32', fontWeight:'600'}}>{p.customSuccess}</Text>}
    </View>
  );
};

export default CustomRulesPanel;
