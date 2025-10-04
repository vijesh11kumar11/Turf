import React from 'react';
import { View, Text, Switch, TextInput } from 'react-native';
import TouchableOpacity from '../common/TouchableOpacity';

export interface SportsManagerProps {
  styles: any;
  layoutEnabled: boolean;
  layoutLoading: boolean;
  sportDisplayCounts: Record<string, number>;
  setSportDisplayCounts: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  showAddSport: boolean;
  setShowAddSport: (b: boolean) => void;
  optionalSportsAdded: string[];
  includeBundles: boolean;
  setIncludeBundles: (b: boolean) => void;
  bundlePricingStrategy: 'EXPLICIT'|'SUM'|'SUM_MULTIPLIER';
  setBundlePricingStrategy: (v: 'EXPLICIT'|'SUM'|'SUM_MULTIPLIER') => void;
  sumMultiplier: string;
  setSumMultiplier: (v: string) => void;
}

const SportsManager: React.FC<SportsManagerProps> = ({
  styles, layoutEnabled, layoutLoading,
  sportDisplayCounts, setSportDisplayCounts,
  showAddSport, setShowAddSport,
  optionalSportsAdded,
  includeBundles, setIncludeBundles,
  bundlePricingStrategy, setBundlePricingStrategy,
  sumMultiplier, setSumMultiplier
}) => {
  if(!layoutEnabled || layoutLoading) return null;
  return (
    <View style={{marginTop:10}}>
      {!showAddSport && (
        <TouchableOpacity
          onPress={()=> setShowAddSport(true)}
          style={[styles.modeBtnSmall,{alignSelf:'flex-start', backgroundColor:'#1565c0', borderColor:'#0d47a1'}]}
        >
          <Text style={styles.modeBtnSmallText}>{optionalSportsAdded.length? 'Manage Sports':'Add Other Sports'}</Text>
        </TouchableOpacity>
      )}
      {showAddSport && (
        <View style={{marginTop:8, padding:12, backgroundColor:'#f5f8fa', borderRadius:12, borderWidth:1, borderColor:'#d0d7de', gap:14}}>
          {['cricket_nets','badminton','swimming'].map(sp=> {
            const label = sp==='cricket_nets'? 'Cricket Nets' : sp==='badminton'? 'Badminton Courts' : 'Swimming Pool';
            const added = !!sportDisplayCounts[sp];
            return (
              <View key={sp} style={{gap:6}}>
                <Text style={{fontSize:12, fontWeight:'600'}}>{label}</Text>
                {sp==='swimming'? (
                  <TouchableOpacity disabled={added} onPress={()=> setSportDisplayCounts(c=> ({...c, [sp]:1}))} style={[styles.modeBtnSmall, added && {opacity:0.5}]}>
                    <Text style={styles.modeBtnSmallText}>{added? 'Added':'Add'}</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={{flexDirection:'row', flexWrap:'wrap', gap:6}}>
                    {[1,2,3,4].map(n=> (
                      <TouchableOpacity key={n} onPress={()=> setSportDisplayCounts(c=> ({...c, [sp]: n}))} style={([styles.unitChip, sportDisplayCounts[sp]===n && styles.unitChipActive]).filter(Boolean)}>
                        <Text style={[styles.unitChipText, sportDisplayCounts[sp]===n && {color:'#fff'}]}>{n}</Text>
                      </TouchableOpacity>
                    ))}
                    {!added && (
                      <TouchableOpacity onPress={()=> !sportDisplayCounts[sp] && setSportDisplayCounts(c=> ({...c, [sp]:1}))} style={[styles.modeBtnSmall,{backgroundColor:'#2e7d32', borderColor:'#1b5e20'}]}>
                        <Text style={styles.modeBtnSmallText}>Add</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            );
          })}
          <View style={{flexDirection:'row', justifyContent:'flex-end'}}>
            <TouchableOpacity onPress={()=> setShowAddSport(false)} style={styles.modeBtnSmall}><Text style={styles.modeBtnSmallText}>Close</Text></TouchableOpacity>
          </View>
        </View>
      )}
      {false && (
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
    </View>
  );
};

export default React.memo(SportsManager);
