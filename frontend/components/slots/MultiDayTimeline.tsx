import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import TouchableOpacity from '../common/TouchableOpacity';

export interface MultiDayTimelineProps {
  styles: any;
  show: boolean;
  dateList: string[];
  canvasUnits: Array<{ id: string; name: string } & any>;
  perUnitPerDate: Record<string, Record<string,{ total:number; booked:number; reserved:number; closed:number }>>;
  occupancyColor: (ratio:number)=> string;
  setSlotDetail: (v: { unitId: string; hour: number; date: string })=> void;
}

const MultiDayTimeline: React.FC<MultiDayTimelineProps> = ({ styles, show, dateList, canvasUnits, perUnitPerDate, occupancyColor, setSlotDetail }) => {
  if(!show || dateList.length===0) return null;
  return (
    <View style={{marginTop:18}}>
      <Text style={{color:'#fff', fontSize:13, fontWeight:'700'}}>Multi-Day Timeline</Text>
      <ScrollView horizontal style={{marginTop:10}} showsHorizontalScrollIndicator={false}>
        <View>
          <View style={{flexDirection:'row', marginLeft:90}}>
            {dateList.map(d=> {
              const dt = new Date(d);
              const lbl = dt.toLocaleDateString(undefined,{ weekday:'short', month:'short', day:'numeric'});
              return (
                <View key={d} style={{width:90, paddingVertical:4, paddingHorizontal:4}}>
                  <Text style={{color:'#fff', fontSize:10, fontWeight:'600', textAlign:'center'}}>{lbl}</Text>
                </View>
              );
            })}
          </View>
          {canvasUnits.map(u => {
            const unitDates = perUnitPerDate[u.id] || {};
            return (
              <View key={u.id} style={{flexDirection:'row', alignItems:'center'}}>
                <View style={{width:90, paddingVertical:6, paddingRight:6}}>
                  <Text style={{color:'#fff', fontSize:11, fontWeight:'600'}} numberOfLines={1}>{u.name}</Text>
                </View>
                {dateList.map(d=> {
                  const stats = unitDates[d];
                  const occ = stats? (stats.booked + stats.reserved)/Math.max(1,stats.total) : 0;
                  const col = stats? occupancyColor(occ) : 'rgba(255,255,255,0.08)';
                  return (
                    <TouchableOpacity
                      key={u.id+':'+d}
                      onPress={()=> setSlotDetail({ unitId:u.id, hour:0, date:d })}
                      style={{width:90, height:42, padding:4, borderWidth:1, borderColor:'#1d4262', backgroundColor:'#0e2234'}}>
                      <View style={{flex:1, backgroundColor:col, borderRadius:6, alignItems:'center', justifyContent:'center'}}>
                        {stats ? (
                          <Text style={{color:'#fff', fontSize:10, fontWeight:'600'}}>{Math.round(occ*100)}%</Text>
                        ) : (
                          <Text style={{color:'#78909c', fontSize:9}}>—</Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            );
          })}
        </View>
      </ScrollView>
      <Text style={{color:'#90caf9', fontSize:10, marginTop:6}}>Percent = (booked+reserved)/total slots for date. Tap cell to open details (hour 0).</Text>
    </View>
  );
};

export default React.memo(MultiDayTimeline);
