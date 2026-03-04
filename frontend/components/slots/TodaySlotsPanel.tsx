import React from 'react';
import * as ReactDOM from 'react-dom';
import { View, Text, ScrollView, TextInput } from 'react-native';
import LockIcon from '../icons/LockIcon';
import UnlockIcon from '../icons/UnlockIcon';
import SunriseIcon from '../icons/SunriseIcon';
import EveningIcon from '../icons/EveningIcon';
import PeakIcon from '../icons/PeakIcon';
import OffPeakIcon from '../icons/OffPeakIcon';
import TouchableOpacity from '../../components/common/TouchableOpacity';
import MiniPitch from './MiniPitch';

// Types for props (kept loose to avoid deep coupling with parent file types)
export interface TodaySlotsPanelProps {
  styles: any;
  // Optional overrides so we can reuse this panel for Week mode
  titleText?: string;
  datePillText?: string;
  // Optionally hide Open actions (for week variant if backend doesn't support OPEN semantics)
  showOpenActions?: boolean;
  todaySlots: any[];
  todaySelected: number[];
  todayEditorMode: 'PRICE'|'CLOSE'|'OPEN';
  todayPriceInput: string;
  todayBasePrice: string;
  // Split-aware base inputs (shown only when splitActive)
  splitActive?: boolean;
  halfBasePrice?: string;
  fullBasePrice?: string;
  // Editor dual inputs when pricing in split mode
  todayPriceHalfInput?: string;
  todayPriceFullInput?: string;
  stagedToday: any[];
  editingTodayId?: string;
  appliedToday?: any[]; // persisted after save
  showTodayEditor: boolean;
  setTodayEditorMode: (m: 'PRICE'|'CLOSE'|'OPEN')=> void;
  setTodayPriceInput: (v: string)=> void;
  setTodayBasePrice: (v: string)=> void;
  setHalfBasePrice?: (v: string)=> void;
  setFullBasePrice?: (v: string)=> void;
  setTodayPriceHalfInput?: (v: string)=> void;
  setTodayPriceFullInput?: (v: string)=> void;
  setShowTodayEditor: (b: boolean)=> void;
  quickCloseAll: ()=> void;
  quickOpenAll: ()=> void;
  quickSetBasePrice: ()=> void;
  quickSetBasePriceValue?: (v: string)=> void;
  // Category-based pricing quick actions
  applyCategoryPricing?: (category: 'offpeak' | 'morning' | 'afternoon' | 'evening') => void;
  categoryPricing?: any; // Category pricing configuration from Dashboard
  selectBlock: (from:number,to:number)=> void;
  selectEveningFull?: ()=> void; // Evening: 6 PM - 1 AM (indices 36-47 + 0-1, non-contiguous)
  toggleTodayHour: (idx:number)=> void;
  clearTodaySelection: ()=> void;
  addStagedToday: (action:'CLOSE'|'PRICE'|'OPEN')=> void;
  editStagedToday: (id:string)=> void;
  removeStagedToday: (id:string)=> void;
  editAppliedToday?: (id:string)=> void;
  deleteAppliedToday?: (id:string)=> void;
  deleteAllToday?: ()=> void;
  resetLabel?: string;
  undoLastToday: ()=> void;
  saveTodayChanges: ()=> Promise<void> | void;
  contiguousGroups: (indices:number[])=> number[][];
  idxToLabel: (i:number)=> string;
  theme?: 'light' | 'stadium'; // optional dark variant when embedded in Stadium View
  // Split price overrides per slot index (optimistic UI)
  splitOverrides?: Record<number,{half?:number; full?:number}>;
  // Sport type for visual rendering
  sportType?: string;
  // Multi-sport mode (All Sports view)
  isAllSportsMode?: boolean;
  // When used in week editor, allow per-sport edits via this handler
  isWeekMode?: boolean;
  addStagedPerSport?: (sport: string, action: 'PRICE'|'CLOSE'|'OPEN', price?: number, idx?: number) => void;
  availableSports?: string[];
  // Actual generated slots map: unitId -> slots[] (from parent screen)
  slotsMap?: Record<string, any[]>;
  // Layout units metadata (to resolve unit -> sport and name)
  layoutUnits?: any[];
  // Lock/unlock support for Week mode
  isLocked?: boolean;
  onUnlock?: ()=> void;
}

const TodaySlotsPanel: React.FC<TodaySlotsPanelProps> = (props) => {
  const {
    styles,
  titleText,
  datePillText,
  showOpenActions = true,
    todaySlots,
    todaySelected,
    todayEditorMode,
    todayPriceInput,
    todayBasePrice,
  splitActive=false,
  halfBasePrice='',
  fullBasePrice='',
  todayPriceHalfInput='',
  todayPriceFullInput='',
  stagedToday,
  editingTodayId,
  appliedToday=[],
    showTodayEditor,
    setTodayEditorMode,
    setTodayPriceInput,
    setTodayBasePrice,
  setHalfBasePrice,
  setFullBasePrice,
  setTodayPriceHalfInput,
  setTodayPriceFullInput,
    quickCloseAll,
    quickOpenAll,
    quickSetBasePrice,
  quickSetBasePriceValue,
    applyCategoryPricing,
    categoryPricing,
    selectBlock,
    toggleTodayHour,
    clearTodaySelection,
    addStagedToday,
    editStagedToday,
  removeStagedToday,
  editAppliedToday,
  deleteAppliedToday,  deleteAllToday,    undoLastToday,
    saveTodayChanges,
    contiguousGroups,
    idxToLabel,
  theme='light',
  sportType='football',
  splitOverrides,
  isAllSportsMode=false,
  availableSports=[],
  isLocked=false,
  onUnlock
  } = props;

  const [multiSportPopupIdx, setMultiSportPopupIdx] = React.useState<number | undefined>(undefined);
  
  const isStadium = theme==='stadium';
  // Reusable dark overrides
  const darkChip = { backgroundColor:'#17364d', borderColor:'#275372' } as const;
  const darkChipText = { color:'#dce9f3' } as const;
  const darkBtn = { backgroundColor:'#17364d', borderColor:'#275372' } as const;
  const darkBtnActive = { backgroundColor:'#1976d2', borderColor:'#1976d2' } as const;
  const darkBtnText = { color:'#e1f5fe' } as const;
  const darkInput = { backgroundColor:'#10293d', color:'#e1f5fe', borderColor:'#275372' } as const;

  const [infoIdx,setInfoIdx] = React.useState<number|undefined>(undefined);

  const slotsMapLocal = props.slotsMap || {};
  const layoutUnitsLocal = props.layoutUnits || [];
  const popupRef = React.useRef<HTMLDivElement | null>(null);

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

  return (
    <View style={[styles.section,{marginTop:16}, isStadium && {backgroundColor:'transparent', borderWidth:0, paddingHorizontal:0, paddingTop:0}]}> 
      {/* popup indicator removed */}
      <Text style={styles.todayTitle}>{titleText || 'Today'}</Text>
      <View style={[styles.todayDatePill, isStadium && {backgroundColor:'#17364d', borderColor:'#275372'}]}>
        <Text style={[styles.todayDateText, isStadium && {color:'#e1f5fe'}]}>
          {datePillText || new Date().toLocaleDateString(undefined,{weekday:'short', month:'short', day:'numeric', year:'numeric'})}
        </Text>
      </View>
      <View style={styles.rowWrap}>
        {['Open Slots','Closed Slots','Priced Slots','Conflicts'].map(label=> {
          let val='0';
          const openCount = todaySlots.filter(s=> {
            if(s.pending && s.pendingAction==='CLOSE') return false;
            if(s.pending && s.pendingAction==='OPEN') return true;
            return s.status==='open';
          }).length;
          const closedCount = todaySlots.filter(s=> {
            if(s.pending && s.pendingAction==='CLOSE') return true;
            return s.status==='closed';
          }).length;
          const pricedCount = todaySlots.filter(s=> {
            if(s.pending && s.pendingAction==='CLOSE') return false; // closed overrides price
            if(s.pending && s.pendingAction==='PRICE') return true;
            return s.status==='priced';
          }).length;
          if(label==='Open Slots') val = openCount.toString();
          if(label==='Closed Slots') val = closedCount.toString();
          if(label==='Priced Slots') val = pricedCount.toString();
          if(label==='Conflicts') val = '0';
          return <View key={label} style={[styles.statusChip, isStadium && darkChip]}><Text style={[styles.statusChipText, isStadium && darkChipText]}>{label}: {val}</Text></View>;
        })}
      </View>
      <View style={{flexDirection:'row', flexWrap:'wrap', gap:8, marginTop:12}}>
        <TouchableOpacity onPress={quickCloseAll} style={[styles.quickBtn, isStadium && {backgroundColor:'#c62828', flexDirection:'row', alignItems:'center', gap:6}]}>
          <LockIcon size={14} color="#fff" />
          <Text style={styles.quickBtnText}>Close</Text>
        </TouchableOpacity>
        {showOpenActions && (
          <TouchableOpacity onPress={quickOpenAll} style={[styles.quickBtn, isStadium && {backgroundColor:'#2e7d32', flexDirection:'row', alignItems:'center', gap:6}]}>
            <UnlockIcon size={14} color="#fff" />
            <Text style={styles.quickBtnText}>Open</Text>
          </TouchableOpacity>
        )}
        {deleteAllToday && (
          <TouchableOpacity onPress={deleteAllToday} style={[styles.quickBtn, isStadium && {backgroundColor:'#ff9800', flexDirection:'row', alignItems:'center', gap:6}]}> 
            <Text style={styles.quickBtnText}>{props.resetLabel || 'Reset Today'}</Text>
          </TouchableOpacity>
        )}
        {splitActive ? (
          <View style={[styles.basePriceBox, isStadium && {backgroundColor:'#10293d', borderColor:'#275372'}]}> 
            <View style={{flex:1, flexDirection:'row', gap:6}}>
              <TextInput
                placeholder='₹ Half Base'
                placeholderTextColor={isStadium? '#5d7b91': undefined}
                value={halfBasePrice}
                onChangeText={(t)=> setHalfBasePrice?.(t)}
                keyboardType='numeric'
                style={[styles.input,{flex:1, marginTop:0}, isStadium && darkInput]}
              />
              <TextInput
                placeholder='₹ Full Base'
                placeholderTextColor={isStadium? '#5d7b91': undefined}
                value={fullBasePrice}
                onChangeText={(t)=> setFullBasePrice?.(t)}
                keyboardType='numeric'
                style={[styles.input,{flex:1, marginTop:0}, isStadium && darkInput]}
              />
            </View>
            <TouchableOpacity
              onPress={()=> {
                const val = (halfBasePrice||fullBasePrice||'').trim();
                if(!val) return;
                if(quickSetBasePriceValue) quickSetBasePriceValue(val); else { setTodayBasePrice(val); setTimeout(()=> quickSetBasePrice(), 0); }
              }}
              style={[styles.modeBtnSmall,{marginLeft:6}, isStadium && darkBtn]}
            >
              <Text style={[styles.modeBtnSmallText, isStadium && darkBtnText]}>Set Base</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={[styles.basePriceBox, isStadium && {backgroundColor:'#10293d', borderColor:'#275372'}]}> 
            <TextInput placeholder='Base Price' placeholderTextColor={isStadium? '#5d7b91': undefined} value={todayBasePrice} onChangeText={setTodayBasePrice} keyboardType='numeric' style={[styles.input,{flex:1, marginTop:0}, isStadium && darkInput]} />
            <TouchableOpacity onPress={quickSetBasePrice} style={[styles.modeBtnSmall,{marginLeft:6}, isStadium && darkBtn]}><Text style={[styles.modeBtnSmallText, isStadium && darkBtnText]}>Set Base</Text></TouchableOpacity>
          </View>
        )}
        {/* Off Peak: 1 AM - 5 AM => half-hour indices 2 .. 11 */}
        <TouchableOpacity 
          onPress={() => selectBlock(2,11)} 
          style={[styles.presetBtn, isStadium && darkChip,{flexDirection:'row', alignItems:'center', gap:6}]}
        >
          <OffPeakIcon size={14} color={isStadium? '#90caf9':'#64b5f6'} />
          <Text style={[styles.presetText, isStadium && darkChipText]}>Off Peak</Text>
        </TouchableOpacity>
        {/* Morning: 6 AM - 11 AM => indices 12 .. 23 */}
        <TouchableOpacity 
          onPress={() => selectBlock(12,23)} 
          style={[styles.presetBtn, isStadium && darkChip,{flexDirection:'row', alignItems:'center', gap:6}]}
        >
          <SunriseIcon size={14} color={isStadium? '#ffa726':'#ff9800'} />
          <Text style={[styles.presetText, isStadium && darkChipText]}>Morning</Text>
        </TouchableOpacity>
        {/* Afternoon: 12 PM - 5 PM => indices 24 .. 35 */}
        <TouchableOpacity 
          onPress={() => selectBlock(24,35)} 
          style={[styles.presetBtn, isStadium && darkChip,{flexDirection:'row', alignItems:'center', gap:6}]}
        >
          <PeakIcon size={14} color={isStadium? '#ef5350':'#e53935'} />
          <Text style={[styles.presetText, isStadium && darkChipText]}>Afternoon</Text>
        </TouchableOpacity>
        {/* Evening: 6 PM - 1 AM => indices 36 .. 47 + 0 .. 1 */}
        <TouchableOpacity 
          onPress={() => props.selectEveningFull ? props.selectEveningFull() : selectBlock(36,47)} 
          style={[styles.presetBtn, isStadium && darkChip,{flexDirection:'row', alignItems:'center', gap:6}]}
        >
          <EveningIcon size={14} color={isStadium? '#ffb300':'#ffa000'} />
          <Text style={[styles.presetText, isStadium && darkChipText]}>Evening</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginTop:16}}>
        <View style={{flexDirection:'row'}}>
          {todaySlots.map(slot=> {
            // Multi-sport mode rendering
            if(isAllSportsMode && slot.multiSportData) {
              const getSportIcon = (sport: string) => {
                const normalized = sport.toLowerCase();
                if(normalized.includes('basket')) return '🏀';
                if(normalized.includes('golf')) return '⛳';
                if(normalized.includes('cricket')) return '🏏';
                if(normalized.includes('tennis')) return '🎾';
                if(normalized.includes('badminton')) return '🏸';
                return '⚽'; // football/turf default
              };
              
              const sportsData = Object.entries(slot.multiSportData);
              const displaySports = sportsData.slice(0, 2); // Show first 2 sports
              const hasMore = sportsData.length > 2;
              
              return (
                <View
                  key={slot.idx}
                  style={[
                    styles.todayHourBox,
                    {backgroundColor:'transparent', padding:4, justifyContent:'flex-start', alignItems:'center', position:'relative'},
                    isStadium && {borderWidth:1, borderColor:'#1d3c56'}
                  ]}
                >
                  {/* Multi-sport container with 3 vertical sections */}
                  <View style={{width:72, height:48, flexDirection:'row', borderRadius:4, overflow:'hidden', backgroundColor: isStadium? '#0f2234':'#1d3c56'}}>
                    {/* Section 1: First sport */}
                    {displaySports[0] && (
                      <TouchableOpacity
                        onPress={()=> {
                          console.log('🔵 Clicked sport 1, slot:', slot.idx);
                          setMultiSportPopupIdx(slot.idx);
                        }}
                        style={{flex:1, alignItems:'center', justifyContent:'center', borderRightWidth:1, borderColor: isStadium? '#275372':'#456'}}
                      >
                        <Text style={{fontSize:20}}>{getSportIcon(displaySports[0][0])}</Text>
                      </TouchableOpacity>
                    )}
                    {/* Section 2: Second sport */}
                    {displaySports[1] && (
                      <TouchableOpacity
                        onPress={()=> {
                          console.log('🔵 Clicked sport 2, slot:', slot.idx);
                          setMultiSportPopupIdx(slot.idx);
                        }}
                        style={{flex:1, alignItems:'center', justifyContent:'center', borderRightWidth:1, borderColor: isStadium? '#275372':'#456'}}
                      >
                        <Text style={{fontSize:20}}>{getSportIcon(displaySports[1][0])}</Text>
                      </TouchableOpacity>
                    )}
                    {/* Section 3: Three dots or third sport icon */}
                    <TouchableOpacity
                      onPress={()=> {
                        console.log('🔵 Clicked three dots, slot:', slot.idx);
                        setMultiSportPopupIdx(slot.idx);
                      }}
                      style={{flex:1, alignItems:'center', justifyContent:'center'}}
                    >
                      <Text style={{fontSize:16, color:'#90caf9', fontWeight:'800'}}>⋮</Text>
                    </TouchableOpacity>
                  </View>
                  
                  {/* Time label */}
                  <View style={{marginTop:4, backgroundColor: isStadium? '#0d2233':'rgba(0,0,0,0.45)', paddingHorizontal:6, paddingVertical:2, borderRadius:6}}>
                    <Text style={{fontSize:10, fontWeight:'600', color:'#fff'}}>{idxToLabel(slot.idx)}</Text>
                  </View>
                  
                  {/* Popup showing all sports details (rendered via portal on web) */}
                  {multiSportPopupIdx === slot.idx && (() => {
                    const popupInner = (
                      <View style={{
                        backgroundColor: isStadium? '#0d2233':'#1976d2',
                        borderRadius:8,
                        paddingVertical:10,
                        paddingHorizontal:12,
                        borderWidth:2,
                        borderColor: isStadium? '#275372':'#0d47a1',
                        minWidth:220,
                        elevation:10,
                        shadowColor:'#000',
                        shadowOffset:{width:0, height:4},
                        shadowOpacity:0.3,
                        shadowRadius:8
                      }}>
                        <TouchableOpacity
                          onPress={()=> setMultiSportPopupIdx(undefined)}
                          style={{position:'absolute', top:4, right:4, padding:4}}
                        >
                          <Text style={{fontSize:14, color:'#fff', fontWeight:'800'}}>✕</Text>
                        </TouchableOpacity>
                        <Text style={{fontSize:12, fontWeight:'700', color:'#fff', marginBottom:8}}>{idxToLabel(slot.idx)}</Text>
                        {(() => {
                        // Build per-sport rows using actual generated slots when available, fallback to rule data
                        const out: any[] = [];
                        const sportsSet = new Set<string>();
                        // from rule-derived data
                        sportsData.forEach(([s])=> sportsSet.add(s));
                        // also include sports from layout units
                        layoutUnitsLocal.forEach(u=> {
                          const unitSport = (u.sportId?.name || u.metadata?.sport || 'football').toString().toLowerCase();
                          sportsSet.add(unitSport);
                        });

                        sportsSet.forEach(sport => {
                          // find units for this sport
                          const units = layoutUnitsLocal.filter((u:any)=> ((u.sportId?.name || u.metadata?.sport)||'').toString().toLowerCase() === sport);
                          const unitStatuses: any[] = [];
                          // compute hour/minute from half-index
                          const halfIdx = slot.idx;
                          const hour = Math.floor(halfIdx/2);
                          const minute = (halfIdx%2) ? 30 : 0;
                          units.forEach((u:any)=> {
                            const list = slotsMapLocal[u._id] || [];
                            const matched = list.find((ss:any)=> {
                              const d = new Date(ss.startTime);
                              return d.getHours() === hour && d.getMinutes() === minute;
                            });
                            if(matched){
                              unitStatuses.push({ id: u._id, name: u.name || u._id, status: matched.status, price: matched.price });
                            } else {
                              // no generated slot for this unit at this hour
                              // leave out here; fallback will use rule data
                            }
                          });

                          // If we have unitStatuses, use them; else fallback to rule data if present
                          const ruleData = slot.multiSportData?.[sport];
                          out.push({ sport, units: unitStatuses, rule: ruleData });
                        });

                        return out.map(row => (
                          <View key={row.sport} style={{marginBottom:6}}>
                            <View style={{flexDirection:'row', alignItems:'center', gap:8}}>
                              <Text style={{fontSize:18}}>{getSportIcon(row.sport)}</Text>
                              <Text style={{fontSize:11, color:'#e1f5fe', textTransform:'capitalize'}}>{row.sport}:</Text>
                              {row.units && row.units.length>0 ? (
                                <View style={{flexDirection:'row', gap:6}}>
                                  {row.units.map((u:any, idx:number)=> (
                                    <View key={u.id} style={{backgroundColor:'#10293d', paddingHorizontal:8, paddingVertical:4, borderRadius:6, borderWidth:1, borderColor:'#275372'}}>
                                      <Text style={{fontSize:11, color:'#e1f5fe'}}>{u.name} • {u.status}{u.price? ` • ₹${u.price}` : ''}</Text>
                                    </View>
                                  ))}
                                </View>
                              ) : (
                                // fallback to rule-derived summary (read-only)
                                row.rule ? (
                                  row.rule.status === 'closed' ? (
                                    <Text style={{fontSize:11, fontWeight:'700', color:'#ef5350'}}>Closed</Text>
                                  ) : row.rule.status === 'priced' || row.rule.status === 'PRICE' || row.rule.price ? (
                                    <Text style={{fontSize:11, fontWeight:'700', color:'#81c784'}}>₹{row.rule.price ?? row.rule}</Text>
                                  ) : (
                                    <Text style={{fontSize:11, fontWeight:'600', color:'#90caf9'}}>Open</Text>
                                  )
                                ) : (
                                  <Text style={{fontSize:11, fontWeight:'600', color:'#90caf9'}}>No slots</Text>
                                )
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
            
            // Single sport mode rendering (original logic)
            const sel = todaySelected.includes(slot.idx);
            const previewing = sel && showTodayEditor;
            // Determine overlay tint; PREVIEW takes precedence over existing pending state for clarity.
            let overlay: string | undefined;
            const previewClose = previewing && todayEditorMode==='CLOSE';
            const previewOpen = previewing && todayEditorMode==='OPEN';
            const previewPrice = previewing && todayEditorMode==='PRICE';
            if(previewClose) overlay='rgba(198,40,40,0.55)';
            else if(previewOpen) overlay='rgba(46,125,50,0.35)';
            else if(previewPrice) overlay='rgba(25,118,210,0.28)';
            else if(slot.pending){
              if(slot.pendingAction==='CLOSE') overlay='rgba(198,40,40,0.55)';
              else if(slot.pendingAction==='PRICE') overlay='rgba(25,118,210,0.55)';
              else if(slot.pendingAction==='OPEN') overlay='rgba(46,125,50,0.35)';
            } else if(slot.status==='closed') overlay='rgba(198,40,40,0.55)';
            else if(slot.status==='priced') overlay='rgba(25,118,210,0.28)';

            // Decide badge content (priority: preview -> pending -> actual)
            let badgeType: 'open'|'closed'|'price'|undefined;
            let badgeValue: number|undefined;
            if(previewClose) badgeType='closed';
            else if(previewOpen) badgeType='open';
            else if(previewPrice){
              if(splitActive){
                if((todayPriceHalfInput||'').trim() || (todayPriceFullInput||'').trim()) { badgeType='price'; badgeValue=parseFloat(todayPriceHalfInput||todayPriceFullInput||'0')||0; }
              } else {
                if(todayPriceInput.trim()) { badgeType='price'; badgeValue=parseFloat(todayPriceInput)||0; }
              }
            } else if(slot.pending){
              if(slot.pendingAction==='CLOSE') badgeType='closed';
              else if(slot.pendingAction==='OPEN') badgeType='open';
              else if(slot.pendingAction==='PRICE'){ badgeType='price'; badgeValue=slot.pendingPrice; }
            } else {
              if(slot.status==='closed') badgeType='closed';
              else if(slot.status==='priced'){ badgeType='price'; badgeValue=slot.price; }
              else if(slot.status==='open') badgeType='open';
            }

            const badgeStyle = (()=> {
              if(badgeType==='closed') return {backgroundColor:'#c62828'};
              if(badgeType==='open') return {backgroundColor:'#2e7d32'};
              if(badgeType==='price') return {backgroundColor:'#0d47a1'};
              return {};
            })();
            // Final override: if underlying slot is closed (from base status) and we're not explicitly previewing OPEN, force closed.
            // No extra forced override: latest (preview/pending) already chosen. Closed base only matters if no newer action.
            // If badgeType price but no value (undefined), suppress badge entirely to avoid lone currency symbol confusion.
            const showBadge = !(badgeType==='price' && badgeValue===undefined);
            const badgeLabel = badgeType==='price'? `₹${badgeValue}` : (badgeType==='closed'? 'Closed' : (badgeType==='open'? 'Open': ''));

            return (
              <TouchableOpacity
                key={slot.idx}
                onPress={()=> toggleTodayHour(slot.idx)}
                style={([
                  styles.todayHourBox,
                  {backgroundColor:'transparent', padding:4, justifyContent:'flex-start', alignItems:'center'},
                  isStadium && {borderWidth:1, borderColor:'#1d3c56'},
                  sel && styles.todayHourSelected,
                  sel && isStadium && {borderColor:'#64b5f6', borderWidth:2}
                ]).filter(Boolean)}
              >
                <MiniPitch width={72} height={48} dim={!sel && !slot.pending && slot.status==='open' && !previewing} overlayColor={overlay} sportType={sportType} />
                <View style={{marginTop:4, backgroundColor: isStadium? '#0d2233':'rgba(0,0,0,0.45)', paddingHorizontal:6, paddingVertical:2, borderRadius:6}}>
                  <Text style={{fontSize:10, fontWeight:'600', color:'#fff'}}>{idxToLabel(slot.idx)}</Text>
                </View>
                {badgeType && showBadge && (
                  splitActive && badgeType==='price' ? (
                    <>
                      <TouchableOpacity
                        onPress={()=> setInfoIdx(prev=> prev===slot.idx? undefined : slot.idx)}
                        style={{position:'absolute', top:4, right:4, width:20, height:20, borderRadius:10, backgroundColor:'#1976d2', alignItems:'center', justifyContent:'center'}}
                      >
                        <Text style={{color:'#fff', fontWeight:'800', fontSize:12}}>i</Text>
                      </TouchableOpacity>
                      {infoIdx===slot.idx && (
                        <View style={{position:'absolute', top:26, right:4, backgroundColor: isStadium? '#10293d':'#0d47a1', borderRadius:8, paddingVertical:6, paddingHorizontal:8, borderWidth:1, borderColor: isStadium? '#275372':'#0b3c8a', minWidth:120}}>
                          {(() => {
                            const ov = splitOverrides?.[slot.idx];
                            const halfDisplay = previewPrice && ((todayPriceHalfInput||'').trim() || (todayPriceFullInput||'').trim())
                              ? (todayPriceHalfInput||'-')
                              : (ov?.half!==undefined ? String(ov.half) : ((halfBasePrice||'').trim()||'-'));
                            const fullDisplay = previewPrice && ((todayPriceHalfInput||'').trim() || (todayPriceFullInput||'').trim())
                              ? (todayPriceFullInput||'-')
                              : (ov?.full!==undefined ? String(ov.full) : ((fullBasePrice||'').trim()||'-'));
                            return (
                              <>
                                <Text style={{color:'#e1f5fe', fontSize:11, fontWeight:'700'}}>Half: <Text style={{fontWeight:'800'}}>₹{halfDisplay}</Text></Text>
                                <Text style={{color:'#e1f5fe', fontSize:11, fontWeight:'700', marginTop:2}}>Full: <Text style={{fontWeight:'800'}}>₹{fullDisplay}</Text></Text>
                              </>
                            );
                          })()}
                        </View>
                      )}
                    </>
                  ) : (
                    <View style={{position:'absolute', top:4, right:4, paddingHorizontal:6, paddingVertical:2, borderRadius:6, ...badgeStyle}}>
                      <Text style={{fontSize:9, fontWeight:'700', color:'#fff'}}>{badgeLabel}</Text>
                    </View>
                  )
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
      {showTodayEditor && (
        <View style={[styles.todayEditor, isStadium && {backgroundColor:'#17364d', borderColor:'#275372'}]}> 
          <View style={{flexDirection:'row', gap:8}}>
            <TouchableOpacity onPress={()=> setTodayEditorMode('PRICE')} style={([styles.modeBtnSmall, todayEditorMode==='PRICE' && styles.modeBtnSmallActive, isStadium && darkBtn, isStadium && todayEditorMode==='PRICE' && darkBtnActive]).filter(Boolean)}><Text style={[styles.modeBtnSmallText, isStadium && darkBtnText]}>Price</Text></TouchableOpacity>
            <TouchableOpacity onPress={()=> setTodayEditorMode('CLOSE')} style={([styles.modeBtnSmall, todayEditorMode==='CLOSE' && styles.modeBtnSmallActive, isStadium && darkBtn, isStadium && todayEditorMode==='CLOSE' && darkBtnActive]).filter(Boolean)}><Text style={[styles.modeBtnSmallText, isStadium && darkBtnText]}>Close</Text></TouchableOpacity>
            {showOpenActions && (
              <TouchableOpacity onPress={()=> setTodayEditorMode('OPEN')} style={([styles.modeBtnSmall, todayEditorMode==='OPEN' && styles.modeBtnSmallActive, isStadium && darkBtn, isStadium && todayEditorMode==='OPEN' && darkBtnActive]).filter(Boolean)}><Text style={[styles.modeBtnSmallText, isStadium && darkBtnText]}>Open</Text></TouchableOpacity>
            )}
          </View>
          {todayEditorMode==='PRICE' && (
            splitActive ? (
              <View style={{flexDirection:'row', gap:8, width:'100%'}}>
                <TextInput
                  placeholder='₹ Half Price'
                  placeholderTextColor={isStadium? '#5d7b91': undefined}
                  value={todayPriceHalfInput}
                  onChangeText={(t)=> setTodayPriceHalfInput?.(t)}
                  keyboardType='numeric'
                  style={[styles.input,{marginTop:8, flex:1}, isStadium && darkInput]}
                />
                <TextInput
                  placeholder='₹ Full Price'
                  placeholderTextColor={isStadium? '#5d7b91': undefined}
                  value={todayPriceFullInput}
                  onChangeText={(t)=> setTodayPriceFullInput?.(t)}
                  keyboardType='numeric'
                  style={[styles.input,{marginTop:8, flex:1}, isStadium && darkInput]}
                />
              </View>
            ) : (
              <TextInput placeholder='₹ Price' placeholderTextColor={isStadium? '#5d7b91': undefined} value={todayPriceInput} onChangeText={setTodayPriceInput} keyboardType='numeric' style={[styles.input,{marginTop:8}, isStadium && darkInput]} />
            )
          )}
          <View style={{flexDirection:'row', gap:10, marginTop:10}}>
            <TouchableOpacity onPress={()=> addStagedToday(todayEditorMode)} style={[styles.modeBtnSmall,{backgroundColor:'#1976d2', borderColor:'#1976d2'}]}><Text style={[styles.modeBtnSmallText,{color:'#fff'}]}>{editingTodayId? 'Update':'Stage'}</Text></TouchableOpacity>
            <TouchableOpacity onPress={clearTodaySelection} style={[styles.modeBtnSmall,{backgroundColor:isStadium? '#455a64':'#b0bec5', borderColor:isStadium? '#455a64':'#90a4ae'}]}><Text style={[styles.modeBtnSmallText, isStadium && {color:'#fff'}]}>Cancel</Text></TouchableOpacity>
          </View>
          {todaySelected.length>0 && <Text style={{fontSize:11, marginTop:6, color:isStadium? '#e1f5fe':'#000'}}>Selected: {contiguousGroups(todaySelected).map(g=> `${idxToLabel(g[0])}–${idxToLabel(g[g.length-1]+1)}`).join(', ')}</Text>}
        </View>
      )}
    {(stagedToday.length>0 || appliedToday.length>0) && (
        <View style={[styles.todayStagedBar, isStadium && {backgroundColor:'#10293d', borderColor:'#275372'}]}>
      <Text style={{fontSize:12, fontWeight:'700', color:isStadium? '#e1f5fe':'#000'}}>{appliedToday.length} applied{stagedToday.length? ` • ${stagedToday.length} staging` : ''}</Text>
          {appliedToday.length>0 && (
            <View style={{flexDirection:'row', flexWrap:'wrap', gap:6, marginTop:6}}>
              {appliedToday.map(sc=> (
                <View key={'ap-'+sc.id} style={[styles.stagedChip, {opacity:0.6}, isStadium && {backgroundColor:'#17364d', borderColor:'#275372'}, editingTodayId===sc.id && {borderColor:'#64b5f6', borderWidth:2}]}> 
                  <Text style={[styles.stagedChipText, isStadium && {color:'#e1f5fe'}]}>{sc.scopeLabel}</Text>
                  <View style={{flexDirection:'row', gap:4}}>
                    {editAppliedToday && <TouchableOpacity onPress={()=> editAppliedToday(sc.id)}><Text style={{fontSize:11, color:'#64b5f6'}}>Edit</Text></TouchableOpacity>}
                    {deleteAppliedToday && <TouchableOpacity onPress={()=> deleteAppliedToday(sc.id)}><Text style={{fontSize:11, color:'#ef5350'}}>✕</Text></TouchableOpacity>}
                  </View>
                </View>
              ))}
            </View>
          )}
          <View style={{flexDirection:'row', flexWrap:'wrap', gap:6, marginTop:6}}>
            {stagedToday.map(sc=> (
              <View key={sc.id} style={[styles.stagedChip, isStadium && {backgroundColor:'#17364d', borderColor:'#275372'}, editingTodayId===sc.id && {borderColor:'#64b5f6', borderWidth:2}]}> 
                <Text style={[styles.stagedChipText, isStadium && {color:'#e1f5fe'}]}>{sc.scopeLabel}</Text>
                <View style={{flexDirection:'row', gap:4}}>
                  <TouchableOpacity onPress={()=> editStagedToday(sc.id)}><Text style={{fontSize:11, color:'#64b5f6'}}>Edit</Text></TouchableOpacity>
                  <TouchableOpacity onPress={()=> removeStagedToday(sc.id)}><Text style={{fontSize:11, color:'#ef5350'}}>✕</Text></TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
          {stagedToday.length>0 && (
            <View style={{flexDirection:'row', gap:10, marginTop:10}}>
              <TouchableOpacity disabled={stagedToday.length===0} onPress={undoLastToday} style={([styles.modeBtnSmall, stagedToday.length===0 && {opacity:0.4}, isStadium && darkBtn]).filter(Boolean)}><Text style={[styles.modeBtnSmallText, isStadium && darkBtnText]}>Undo</Text></TouchableOpacity>
              {/* Save button removed - use main "Save & Apply Changes" button above */}
            </View>
          )}
          {isLocked && onUnlock && (
            <View style={{marginTop:10}}>
              <TouchableOpacity onPress={onUnlock} style={[styles.modeBtnSmall,{backgroundColor:'#f57c00', borderColor:'#f57c00'}]}>
                <Text style={[styles.modeBtnSmallText,{color:'#fff'}]}>Edit</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

export default TodaySlotsPanel;
