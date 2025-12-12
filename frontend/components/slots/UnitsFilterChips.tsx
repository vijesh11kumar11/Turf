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
  const getSportInfo = (sk:string) => {
    const normalized = sk.toLowerCase();
    switch(normalized) {
      case 'football': return { icon: '⚽', label: 'turf' };
      case 'basketball': return { icon: '🏀', label: 'basketball' };
      case 'golf': return { icon: '⛳', label: 'golf' };
      case 'cricket': case 'cricket_nets': return { icon: '🏏', label: 'cricket' };
      case 'badminton': return { icon: '🏸', label: 'badminton' };
      case 'tennis': return { icon: '🎾', label: 'tennis' };
      case 'volleyball': case 'volley': case 'vooll': return { icon: '🏐', label: 'volleyball' };
      case 'swimming': case 'swimming_pool': return { icon: '🏊', label: 'swimming' };
      case 'hockey': return { icon: '🏑', label: 'hockey' };
      default: return { icon: '🏟️', label: normalized };
    }
  };

  if(distinctSports.length<=1) return null;
  return (
    <View style={[styles.rowWrap,{marginTop:10}]}> 
      <TouchableOpacity onPress={()=> setSelectedSports([])} style={([styles.modeBtnSmall, selectedSports.length===0 && styles.modeBtnSmallActive]).filter(Boolean)}>
        <Text style={styles.modeBtnSmallText}>All Sports</Text>
      </TouchableOpacity>
      {distinctSports.map(sk=> {
        const active = selectedSports.includes(sk);
        const sport = getSportInfo(sk);
        return (
          <TouchableOpacity key={sk} onPress={()=> setSelectedSports(prev=> active? prev.filter(s=> s!==sk) : [...prev, sk])} style={([styles.modeBtnSmall, active && styles.modeBtnSmallActive]).filter(Boolean)}>
            <Text style={styles.modeBtnSmallText}>{sport.icon} {sport.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

export default React.memo(UnitsFilterChips);
