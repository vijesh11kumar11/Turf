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
  setStartDate: (s:string)=> void;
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
  theme?: 'light'|'stadium';
}

const WeekSlotsPanel: React.FC<WeekSlotsPanelProps> = (props) => {
  const {
    styles, parsedStart, startDate, computedWeekEnd, startDayName, endDayName, setStartDate,
    showManage, setShowManage, weekRanges, activeRangeId, addWeekRange, removeWeekRange,
    setActiveRangeId, updateWeekRange, weekDates, selectDayChip, theme
  } = props;

  const isStadium = theme==='stadium';

  return (
    <>
      {/* Start/End inputs inside Stadium View */}
      <View style={{marginTop:8, flexDirection:'row', alignItems:'center', gap:8}}>
        <TextInput
          style={[styles.input, {flex:1, marginTop:0}, isStadium && {backgroundColor:'#17364d', borderColor:'#275372', color:'#e1f5fe'}]}
          placeholder='Start YYYY-MM-DD'
          placeholderTextColor={isStadium? '#5d7b91': undefined}
          value={startDate}
          onChangeText={setStartDate}
        />
        <TextInput
          editable={false}
          style={[styles.input, {flex:1, marginTop:0}, isStadium && {backgroundColor:'#0e314b', borderColor:'#275372', color:'#bcd3e6'}]}
          placeholder='End (auto)'
          placeholderTextColor={isStadium? '#5d7b91': undefined}
          value={computedWeekEnd}
        />
      </View>
      {parsedStart && (
        <View style={{marginTop:8}}>
          <Text style={[{fontSize:12,fontWeight:'600'}, isStadium && {color:'#bcd3e6'}]}>Week Range: {startDate} ({startDayName}) to {computedWeekEnd} ({endDayName})</Text>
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
        <View style={[styles.section, isStadium? {backgroundColor:'#0f2234', borderColor:'#1d3d57'} : {backgroundColor:'#fafafa'}]}>
          <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
            <Text style={[styles.subTitle, isStadium && {color:'#e1f5fe'}]}>Manage (Select Day Range)</Text>
            <TouchableOpacity onPress={addWeekRange} style={[styles.chip,{backgroundColor:'#1976d2', borderColor:'#1976d2'}]}><Text style={{color:'#fff', fontWeight:'600'}}>+</Text></TouchableOpacity>
          </View>
          <Text style={[{fontSize:12}, isStadium && {color:'#bcd3e6'}]}>Week window: {startDate} to {computedWeekEnd}</Text>
          {weekRanges.map(r=> {
            const isActive = r.id===activeRangeId;
            return (
              <View key={r.id} style={[styles.rangeCard, isActive && styles.rangeCardActive, isStadium && {backgroundColor:'#10293d', borderColor:'#275372'}]}>
                <TouchableOpacity activeOpacity={0.8} onPress={()=> setActiveRangeId(r.id)} style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
                  <Text style={[{fontWeight:'700'}, isStadium && {color:'#e1f5fe'}]}>Range {r.startDate} → {r.endDate}</Text>
                  <View style={{flexDirection:'row', alignItems:'center', gap:8}}>
                    {weekRanges.length>1 && (
                      <TouchableOpacity onPress={()=> removeWeekRange(r.id)} style={[styles.chip,{backgroundColor:'#d32f2f',borderColor:'#d32f2f'}]}><Text style={[styles.chipText,{color:'#fff'}]}>X</Text></TouchableOpacity>
                    )}
                  </View>
                </TouchableOpacity>
                {isActive && (
                  <View style={{marginTop:6}}>
                    <Text style={[{fontSize:11}, isStadium && {color:'#bcd3e6'}]}>Start & End (no overlaps)</Text>
                    <Text style={[styles.patternHeader,{marginTop:4}, isStadium && {color:'#e1f5fe'}]}>Start</Text>
                    <View style={styles.rowWrap}>
                      {weekDates.map(d=> (
                        <TouchableOpacity key={d.date} onPress={()=> selectDayChip(r.id,'start',d.date)} style={([styles.chip, r.startDate===d.date && styles.chipActive, isStadium && {backgroundColor:'#17364d', borderColor:'#275372'}, isStadium && r.startDate===d.date && {backgroundColor:'#1976d2', borderColor:'#1976d2'}]).filter(Boolean)}><Text style={[styles.chipText, isStadium && {color:'#e1f5fe'}, isStadium && r.startDate===d.date && {color:'#fff'}]}>{d.label}</Text></TouchableOpacity>
                      ))}
                    </View>
                    <Text style={[styles.patternHeader,{marginTop:8}, isStadium && {color:'#e1f5fe'}]}>End</Text>
                    <View style={styles.rowWrap}>
                      {weekDates.map(d=> (
                        <TouchableOpacity key={d.date} onPress={()=> selectDayChip(r.id,'end',d.date)} style={([styles.chip, r.endDate===d.date && styles.chipActive, isStadium && {backgroundColor:'#17364d', borderColor:'#275372'}, isStadium && r.endDate===d.date && {backgroundColor:'#1976d2', borderColor:'#1976d2'}]).filter(Boolean)}><Text style={[styles.chipText, isStadium && {color:'#e1f5fe'}, isStadium && r.endDate===d.date && {color:'#fff'}]}>{d.label}</Text></TouchableOpacity>
                      ))}
                    </View>
                    <View style={styles.row}>
                      <TextInput value={r.startDate} onChangeText={v=> updateWeekRange(r.id,'start',v)} style={[styles.input, isStadium && {backgroundColor:'#17364d', borderColor:'#275372', color:'#e1f5fe'}]} placeholder='Start YYYY-MM-DD' placeholderTextColor={isStadium? '#5d7b91': undefined} />
                      <TextInput value={r.endDate} onChangeText={v=> updateWeekRange(r.id,'end',v)} style={[styles.input, isStadium && {backgroundColor:'#17364d', borderColor:'#275372', color:'#e1f5fe'}]} placeholder='End YYYY-MM-DD' placeholderTextColor={isStadium? '#5d7b91': undefined} />
                    </View>
                    {/* Hour Management UI removed per request */}
                  </View>
                )}
              </View>
            );
          })}
          <Text style={[{fontSize:11,color:'#555',marginTop:6}, isStadium && {color:'#90caf9'}]}>Tap a range to edit. Overlaps blocked automatically.</Text>
          <Text style={[{fontSize:11,color:'#555',marginTop:10}, isStadium && {color:'#90caf9'}]}>On submit we create rules for every day in the chosen range.</Text>
        </View>
      )}
    </>
  );
};

export default WeekSlotsPanel;
