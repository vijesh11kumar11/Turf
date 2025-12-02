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
        <View style={{marginTop:8, padding:12, backgroundColor:'#f5f8fa', borderRadius:12, borderWidth:1, borderColor:'#d0d7de', gap:10}}>
          <Text style={{fontSize:13, fontWeight:'600', color:'#333'}}>Select Sports</Text>
          <View style={{flexDirection:'row', flexWrap:'wrap', gap:8}}>
            {[
              {key: 'cricket_nets', label: 'Cricket Nets', inputLabel: 'Number of Nets'},
              {key: 'badminton', label: 'Badminton Courts', inputLabel: 'Number of Courts'},
              {key: 'swimming', label: 'Swimming Pool', inputLabel: 'Add Pool'}
            ].map(sport=> {
              const added = !!sportDisplayCounts[sport.key];
              return (
                <TouchableOpacity 
                  key={sport.key}
                  onPress={()=> {
                    if(!added){
                      const count = sport.key === 'swimming' ? 1 : parseInt(prompt(`${sport.inputLabel}:`, '2') || '0');
                      if(count > 0) setSportDisplayCounts(c=> ({...c, [sport.key]: count}));
                    }
                  }}
                  style={[
                    styles.modeBtnSmall,
                    {paddingHorizontal:16, paddingVertical:10},
                    added && {backgroundColor:'#2e7d32', borderColor:'#1b5e20'}
                  ]}
                >
                  <Text style={[styles.modeBtnSmallText, added && {color:'#fff'}]}>
                    {sport.label} {added && `(${sportDisplayCounts[sport.key]})`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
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
