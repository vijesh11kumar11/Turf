import React from 'react';
import { View, Text } from 'react-native';
import TouchableOpacity from '../common/TouchableOpacity';

export interface UnitsFilterChipsProps {
  styles: any;
  distinctSports: string[];
  selectedSports: string[];
  setSelectedSports: React.Dispatch<React.SetStateAction<string[]>>;
}

const UnitsFilterChips: React.FC<UnitsFilterChipsProps> = ({ styles, distinctSports, selectedSports, setSelectedSports }) => {
  const labelFor = (sk:string) => sk==='football'? 'turf' : (sk==='cricket_nets'? 'cricket' : sk==='badminton'? 'badminton' : sk==='swimming'? 'swimming' : sk);
  if(distinctSports.length<=1) return null;
  return (
    <View style={[styles.rowWrap,{marginTop:10}]}> 
      <TouchableOpacity onPress={()=> setSelectedSports([])} style={([styles.modeBtnSmall, selectedSports.length===0 && styles.modeBtnSmallActive]).filter(Boolean)}>
        <Text style={styles.modeBtnSmallText}>All Sports</Text>
      </TouchableOpacity>
      {distinctSports.map(sk=> {
        const active = selectedSports.includes(sk);
        return (
          <TouchableOpacity key={sk} onPress={()=> setSelectedSports(prev=> active? prev.filter(s=> s!==sk) : [...prev, sk])} style={([styles.modeBtnSmall, active && styles.modeBtnSmallActive]).filter(Boolean)}>
            <Text style={styles.modeBtnSmallText}>{labelFor(sk)}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

export default React.memo(UnitsFilterChips);
