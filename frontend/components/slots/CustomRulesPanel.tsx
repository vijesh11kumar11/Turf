import React from 'react';
import { View, Text, TextInput, Platform, Alert } from 'react-native';
import TouchableOpacity from '../../components/common/TouchableOpacity';
import MiniPitch from './MiniPitch';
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
  // Optional: handler to reset ALL custom rules (staged + existing).
  // If provided, this will be called after user confirms reset.
  resetCustomRules?: ()=>void;
}

const CustomRulesPanel: React.FC<CustomRulesPanelProps> = (p) => {
  const dayNamesShort=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const [infoIdx, setInfoIdx] = React.useState<number|undefined>(undefined);
  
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
  
  return (
    <View style={{marginTop:20}}>
      {/* Slot Status Counters */}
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
      
      {/* Base Price Setting */}
      {p.splitActive ? (
        <View style={{flexDirection:'row', alignItems:'center', gap:8, marginBottom:16, backgroundColor:'#10293d', borderColor:'#275372', borderWidth:1, borderRadius:8, padding:10}}>
          <View style={{flex:1, flexDirection:'row', gap:6}}>
            <TextInput
              placeholder="₹ Half Base"
              placeholderTextColor='#5d7b91'
              value={p.customBasePriceHalf}
              onChangeText={p.setCustomBasePriceHalf}
              keyboardType='numeric'
              style={{flex:1, backgroundColor:'#17364d', color:'#e1f5fe', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:10, paddingVertical:6}}
            />
            <TextInput
              placeholder="₹ Full Base"
              placeholderTextColor='#5d7b91'
              value={p.customBasePriceFull}
              onChangeText={p.setCustomBasePriceFull}
              keyboardType='numeric'
              style={{flex:1, backgroundColor:'#17364d', color:'#e1f5fe', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:10, paddingVertical:6}}
            />
          </View>
          <TouchableOpacity
            onPress={() => {
              if(p.quickSetCustomBasePrice) {
                p.quickSetCustomBasePrice();
              } else {
                console.error('quickSetCustomBasePrice is not defined');
              }
            }}
            style={{paddingHorizontal:14, paddingVertical:8, backgroundColor:'#17364d', borderColor:'#275372', borderWidth:1, borderRadius:6}}
          >
            <Text style={{fontSize:11, fontWeight:'600', color:'#e1f5fe'}}>Set Base</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={{flexDirection:'row', alignItems:'center', gap:8, marginBottom:16, backgroundColor:'#10293d', borderColor:'#275372', borderWidth:1, borderRadius:8, padding:10}}>
          <TextInput
            placeholder='Base Price'
            placeholderTextColor='#5d7b91'
            value={p.customBasePrice}
            onChangeText={p.setCustomBasePrice}
            keyboardType='numeric'
            style={{flex:1, backgroundColor:'#17364d', color:'#e1f5fe', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:10, paddingVertical:6}}
          />
          <TouchableOpacity
            onPress={() => {
              if(p.quickSetCustomBasePrice) {
                p.quickSetCustomBasePrice();
              } else {
                console.error('quickSetCustomBasePrice is not defined');
              }
            }}
            style={{paddingHorizontal:14, paddingVertical:8, backgroundColor:'#17364d', borderColor:'#275372', borderWidth:1, borderRadius:6}}
          >
            <Text style={{fontSize:11, fontWeight:'600', color:'#e1f5fe'}}>Set Base</Text>
          </TouchableOpacity>
        </View>
      )}
      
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
                {badgeType==='price' && !p.splitActive && (
                  <View style={{position:'absolute', top:4, right:4, paddingHorizontal:6, paddingVertical:2, borderRadius:6, ...badgeStyle}}>
                    <Text style={{fontSize:9, fontWeight:'700', color:'#fff'}}>₹{badgeValue}</Text>
                  </View>
                )}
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
      
      {/* Editor panel - shown when hours are selected (like week mode) */}
      {p.customHours.length > 0 && (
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
            Alert.alert(
              'Reset custom rules',
              'This will clear all staged rules and reset custom rules. Do you want to continue?',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Reset', style: 'destructive', onPress: ()=> {
                    try {
                      p.setCustomStaged([]);
                      if(p.setSelectedExisting) p.setSelectedExisting([]);
                      if(p.setSelectMode) p.setSelectMode(false);
                      if(p.resetCustomRules) p.resetCustomRules();
                    } catch(err) { console.error('Reset custom rules error', err); }
                } }
              ]
            );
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
