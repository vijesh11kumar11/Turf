import React from 'react';
import { View, Text, TextInput, Platform } from 'react-native';
import TouchableOpacity from '../../components/common/TouchableOpacity';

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
  customAction:'CLOSE'|'PRICE'|undefined; setCustomAction:(a:('CLOSE'|'PRICE'|undefined)|((p:'CLOSE'|'PRICE'|undefined)=>'CLOSE'|'PRICE'|undefined))=>void;
  customPrice:string; setCustomPrice:(v:string)=>void;
  editingRuleId?:string; cancelEdit:()=>void; deleteEditingRule:()=>void;
  stageCustomRule:()=>void;
  showCustomRules:boolean; setShowCustomRules:(b:boolean|((p:boolean)=>boolean))=>void;
  customStaged:any[]; removeStaged:(id:string)=>void; editStaged:(id:string)=>void; formatRulePreview:(r:any)=>string;
  customConflicts:any[]; describeRule:(er:any)=>string;
  existingRules:any[]; expandedRules:string[]; toggleExpandRule:(id:string)=>void; loadExistingRule:(er:any)=>void;
  selectMode:boolean; setSelectMode:(b:boolean)=>void; selectedExisting:string[]; setSelectedExisting:(v:string[])=>void; toggleSelectExisting:(id:string)=>void; deleteSelectedExisting:()=>void; bulkDeleting:boolean; deleteSingleRule:(id:string)=>void;
  focusRuleId?:string; customSuccess:string;
}

const CustomRulesPanel: React.FC<CustomRulesPanelProps> = (p) => {
  const dayNamesShort=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  return (
    <View style={{marginTop:20}}>
      <Text style={p.styles.label}>Days</Text>
      <View style={p.styles.rowWrap}>
        <TouchableOpacity style={([p.styles.chip, p.customDays.filter(d=> d<=5).length===5 && p.styles.chipActive]).filter(Boolean)} onPress={()=> p.toggleCustomDayGroup('weekdays')}><Text style={p.styles.chipText}>Weekdays</Text></TouchableOpacity>
        <TouchableOpacity style={([p.styles.chip, [6,7].every(d=> p.customDays.includes(d)) && p.styles.chipActive]).filter(Boolean)} onPress={()=> p.toggleCustomDayGroup('weekend')}><Text style={p.styles.chipText}>Weekend</Text></TouchableOpacity>
        {[1,2,3,4,5,6,7].map(d=> (
          <TouchableOpacity key={d} style={([p.styles.chip, p.customDays.includes(d) && p.styles.chipActive]).filter(Boolean)} onPress={()=> p.toggleCustomDay(d)}><Text style={p.styles.chipText}>{dayNamesShort[d-1]}</Text></TouchableOpacity>
        ))}
      </View>
      <Text style={p.styles.label}>Exclusions (comma dates)</Text>
      <TextInput style={p.styles.input} placeholder='YYYY-MM-DD,YYYY-MM-DD' value={p.customExclusions} onChangeText={p.setCustomExclusions} />
      <Text style={p.styles.label}>Hours</Text>
      <View style={p.styles.rowWrap}>
        {p.HOURS.map(h=> (
          <TouchableOpacity key={h} disabled={p.isHourLocked(h)} style={([p.styles.hourBox, p.customHours.includes(h) && p.styles.hourPendingBox, p.isHourLocked(h) && {opacity:0.35, backgroundColor:'#bbb'}]).filter(Boolean)} onPress={()=> p.toggleCustomHour(h)}>
            <Text style={[p.styles.hourText, p.isHourLocked(h)&& {textDecorationLine:'line-through'}]}>{p.hourLabel12(h)}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={p.styles.rowWrap}>
        <TouchableOpacity style={p.styles.modeBtnSmall} onPress={()=> p.applyHourPreset('all')}><Text style={p.styles.modeBtnSmallText}>Select All</Text></TouchableOpacity>
        <TouchableOpacity style={p.styles.modeBtnSmall} onPress={()=> p.applyHourPreset('peak')}><Text style={p.styles.modeBtnSmallText}>Peak 6-10 PM</Text></TouchableOpacity>
        <TouchableOpacity style={p.styles.modeBtnSmall} onPress={()=> p.applyHourPreset('morning')}><Text style={p.styles.modeBtnSmallText}>Morning 6-10 AM</Text></TouchableOpacity>
        <TouchableOpacity style={p.styles.modeBtnSmall} onPress={()=> p.applyHourPreset('offpeak')}><Text style={p.styles.modeBtnSmallText}>Off-peak</Text></TouchableOpacity>
        <TouchableOpacity style={p.styles.modeBtnSmall} onPress={()=> p.setCustomHours([])}><Text style={p.styles.modeBtnSmallText}>Clear</Text></TouchableOpacity>
        <TouchableOpacity style={([p.styles.modeBtnSmall, p.retainLastPrice && p.styles.modeBtnSmallActive]).filter(Boolean)} onPress={()=> p.setRetainLastPrice(r=> !r)}><Text style={p.styles.modeBtnSmallText}>Keep Price</Text></TouchableOpacity>
      </View>
      <Text style={p.styles.label}>Action</Text>
      <View style={p.styles.rowWrap}>
        <TouchableOpacity style={([p.styles.chip, p.customAction==='CLOSE' && p.styles.chipActive]).filter(Boolean)} onPress={()=> p.setCustomAction(a=> a==='CLOSE'? undefined:'CLOSE')}><Text style={p.styles.chipText}>Close</Text></TouchableOpacity>
        <TouchableOpacity style={([p.styles.chip, p.customAction==='PRICE' && p.styles.chipActive]).filter(Boolean)} onPress={()=> p.setCustomAction(a=> a==='PRICE'? undefined:'PRICE')}><Text style={p.styles.chipText}>Price</Text></TouchableOpacity>
      </View>
      {p.customAction==='PRICE' && (
        <TextInput style={p.styles.input} placeholder='₹ Price' value={p.customPrice} onChangeText={p.setCustomPrice} keyboardType='numeric' />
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
      <View style={{flexDirection:'row', marginTop:12, gap:10}}>
        <TouchableOpacity style={[p.styles.modeBtnSmall,{backgroundColor:'#455a64', borderColor:'#455a64', flex:1}]} onPress={p.stageCustomRule}>
          <Text style={[p.styles.modeBtnSmallText,{color:'#fff', textAlign:'center'}]}>{p.editingRuleId? 'Update Rule':'Stage Rule'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={([p.styles.modeBtnSmall, p.showCustomRules && p.styles.modeBtnSmallActive, {flex:1}]).filter(Boolean)} onPress={()=> p.setShowCustomRules(s=> !s)}>
          <Text style={[p.styles.modeBtnSmallText,{textAlign:'center'}]}>{p.showCustomRules? 'Hide Rules':'Show Rules'}</Text>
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
                  {!!r.exclusions.length && (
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
