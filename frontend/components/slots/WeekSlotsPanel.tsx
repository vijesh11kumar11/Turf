import React from 'react';
import { View, Text, TextInput } from 'react-native';
import TouchableOpacity from '../../components/common/TouchableOpacity';

export interface WeekSlotsPanelProps {
  styles: any;
  parsedStart: Date | null;
  startDate: string;
  computedWeekEnd: string;
  startDayName: string;
  endDayName: string;
  showManage: boolean;
  setShowManage: (b:boolean)=> void;
  weekRanges: any[];
  activeRangeId?: string;
  addWeekRange: ()=> void;
  removeWeekRange: (id:string)=> void;
  setActiveRangeId: (id:string)=> void;
  updateWeekRange: (id:string, which:'start'|'end', value:string)=> void;
  weekDates: Array<{date:string; label:string; dow:number}>;
  selectDayChip: (id:string, which:'start'|'end', date:string)=> void;
  HOURS: number[];
  hourLabel12: (h:number)=> string;
  hourEditMode: 'closed'|'price'|undefined;
  setHourEditMode: (m:'closed'|'price'|undefined | ((p:'closed'|'price'|undefined)=> 'closed'|'price'|undefined))=> void;
  pendingHours: number[];
  setPendingHours: (h:number[])=> void;
  commitMessage: string;
  setCommitMessage: (s:string)=> void;
  togglePendingHour: (h:number)=> void;
  confirmCommitPending: ()=> void;
  cancelPending: ()=> void;
  clearHourStates: ()=> void;
  updateDraftPrice: (rangeId:string, key:'draftPrice60'|'draftPrice120', value:string)=> void;
  submitting: boolean;
}

const WeekSlotsPanel: React.FC<WeekSlotsPanelProps> = (props) => {
  const {
    styles, parsedStart, startDate, computedWeekEnd, startDayName, endDayName,
    showManage, setShowManage, weekRanges, activeRangeId, addWeekRange, removeWeekRange,
    setActiveRangeId, updateWeekRange, weekDates, selectDayChip, HOURS, hourLabel12,
    hourEditMode, setHourEditMode, pendingHours, setPendingHours, commitMessage,
    togglePendingHour, confirmCommitPending, cancelPending, clearHourStates, updateDraftPrice
  } = props;

  const activeRange = weekRanges.find(r=> r.id===activeRangeId);

  return (
    <>
      {parsedStart && (
        <View style={{marginTop:8}}>
          <Text style={{fontSize:12,fontWeight:'600'}}>Week Range: {startDate} ({startDayName}) to {computedWeekEnd} ({endDayName})</Text>
        </View>
      )}
      {(
        <View style={{marginTop:12, flexDirection:'row', justifyContent:'flex-end'}}>
          <TouchableOpacity onPress={()=> setShowManage(!showManage)} style={styles.manageBtn}>
            <Text style={styles.manageBtnText}>{showManage? 'Hide Manage':'Manage'}</Text>
          </TouchableOpacity>
        </View>
      )}
      {showManage && (
        <View style={[styles.section,{backgroundColor:'#fafafa'}]}>
          <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
            <Text style={styles.subTitle}>Manage (Select Day Range)</Text>
            <TouchableOpacity onPress={addWeekRange} style={[styles.chip,{backgroundColor:'#1976d2', borderColor:'#1976d2'}]}><Text style={{color:'#fff', fontWeight:'600'}}>+</Text></TouchableOpacity>
          </View>
          <Text style={{fontSize:12}}>Week window: {startDate} to {computedWeekEnd}</Text>
          {weekRanges.map(r=> {
            const closedCount = Object.values(r.hourStates).filter((h:any)=> h.close).length;
            const pricedCount = Object.values(r.hourStates).filter((h:any)=> h.prices && !h.close).length;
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
                        <TouchableOpacity key={d.date} onPress={()=> selectDayChip(r.id,'start',d.date)} style={([styles.chip, r.startDate===d.date && styles.chipActive]).filter(Boolean)}><Text style={styles.chipText}>{d.label}</Text></TouchableOpacity>
                      ))}
                    </View>
                    <Text style={[styles.patternHeader,{marginTop:8}]}>End</Text>
                    <View style={styles.rowWrap}>
                      {weekDates.map(d=> (
                        <TouchableOpacity key={d.date} onPress={()=> selectDayChip(r.id,'end',d.date)} style={([styles.chip, r.endDate===d.date && styles.chipActive]).filter(Boolean)}><Text style={styles.chipText}>{d.label}</Text></TouchableOpacity>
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
                        <TouchableOpacity disabled={r.locked} onPress={()=> setHourEditMode(m=> m==='closed'? undefined:'closed')} style={([styles.modeBtnSmall, hourEditMode==='closed' && styles.modeBtnSmallActive, r.locked && {opacity:0.5}]).filter(Boolean)}><Text style={styles.modeBtnSmallText}>Closed</Text></TouchableOpacity>
                        <TouchableOpacity disabled={r.locked} onPress={()=> setHourEditMode(m=> m==='price'? undefined:'price')} style={([styles.modeBtnSmall, hourEditMode==='price' && styles.modeBtnSmallActive, r.locked && {opacity:0.5}]).filter(Boolean)}><Text style={styles.modeBtnSmallText}>Price</Text></TouchableOpacity>
                        <TouchableOpacity disabled={r.locked} onPress={clearHourStates} style={([styles.modeBtnSmall,{backgroundColor:'#d32f2f', borderColor:'#d32f2f'}, r.locked && {opacity:0.4}]).filter(Boolean)}><Text style={[styles.modeBtnSmallText,{color:'#fff'}]}>Clear</Text></TouchableOpacity>
                        <TouchableOpacity
                          disabled={r.locked || !hourEditMode}
                          onPress={()=> {
                            if(!hourEditMode || r.locked) return;
                            const selectable = HOURS.filter(h=> {
                              const st = r.hourStates[h];
                              if(hourEditMode==='closed') return !st?.close;
                              return !(st?.prices && !st.close);
                            });
                            const allSelected = selectable.length>0 && selectable.every(h=> pendingHours.includes(h));
                            setPendingHours(allSelected? [] : selectable);
                          }}
                          style={([styles.modeBtnSmall, (!hourEditMode || r.locked) && {opacity:0.4}]).filter(Boolean)}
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
                      <Text style={{marginTop:12, fontSize:12}}>{r.locked? 'Locked: cannot edit after saving.' : 'Tap hours to select (staged). Press OK to confirm applying to ALL days in this range.'}</Text>
                      <View style={styles.rowWrap}>
                        {HOURS.map(h=> {
                          const st = r.hourStates[h];
                          const isClosed = st?.close;
                          const isPriced = !!st?.prices && !st?.close;
                          const isPending = pendingHours.includes(h);
                          return (
                            <TouchableOpacity key={h} disabled={r.locked} onPress={()=> togglePendingHour(h)} style={([styles.hourBox, isClosed && styles.hourClosedBox, isPriced && styles.hourPricedBox, isPending && styles.hourPendingBox, r.locked && {opacity:0.5}]).filter(Boolean)}> 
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
    </>
  );
};

export default WeekSlotsPanel;
