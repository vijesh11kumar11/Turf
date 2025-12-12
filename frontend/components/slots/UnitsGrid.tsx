import React from 'react';
import { View, Text } from 'react-native';
import TouchableOpacity from '../common/TouchableOpacity';

export interface UnitsGridProps {
  styles: any;
  layoutUnits: any[];
  selectedUnitIds: string[];
  sportDisplayCounts: Record<string, number>;
  footballSplitActive: boolean;
  sportKey: (sp?: string)=> string;
  selectedSports: string[];
  toggleSelectUnit: (id: string)=> void;
}

const UnitsGrid: React.FC<UnitsGridProps> = ({ styles, layoutUnits, selectedUnitIds, sportDisplayCounts, footballSplitActive, sportKey, selectedSports, toggleSelectUnit }) => {
  const getSportName = (unit: any) => {
    // Prefer sportId.name over metadata.sport
    return (unit.sportId?.name || unit.metadata?.sport || 'football').toLowerCase();
  };

  const distinctSports = React.useMemo(()=> {
    const set = new Set<string>();
    layoutUnits.forEach(u=> set.add(getSportName(u)));
    return Array.from(set);
  },[layoutUnits]);

  const filteredList = React.useMemo(()=> {
    const source = selectedSports.length
      ? layoutUnits.filter(u=> selectedSports.includes(sportKey(getSportName(u))||''))
      : layoutUnits;
    return source.filter(u=> {
      if(['HALF_A','HALF_B','FULL'].includes(u.code) && !footballSplitActive) return false;
      if(u.code==='TURF_MAIN' && footballSplitActive) return false;
      const sp = sportKey(getSportName(u));
      // Don't bypass filtering - removed "if(u.sportId) return true;"
      // Now all units go through the same filtering logic
      if(sp && sp !== 'football' && !sportDisplayCounts[sp]) return false;
      if(u.kind==='BUNDLE') {
        return !(sp && sp !== 'football' && !sportDisplayCounts[sp]);
      }
      if(sp && sp !== 'football') {
        const limit = sportDisplayCounts[sp];
        if(!limit) return false;
        const m = /(\d+)/.exec(u.name||'');
        if(m) {
          const idx = parseInt(m[1],10);
          if(idx > limit) return false;
        }
      }
      return true;
    });
  },[layoutUnits, selectedSports, sportDisplayCounts, footballSplitActive, sportKey]);

  return (
    <View style={styles.rowWrap}>
      {filteredList.map(u=> {
        const sel = selectedUnitIds.includes(u._id);
        const isBundle = u.kind==='BUNDLE';
        const sportName = getSportName(u);
        const sportEmoji = sportName === 'basketball' ? '🏀' : sportName === 'golf' ? '⛳' : sportName === 'cricket' ? '🏏' : sportName === 'badminton' ? '🏸' : sportName === 'swimming' || sportName === 'swimming_pool' ? '🏊' : sportName === 'volleyball' ? '🏐' : sportName === 'tennis' ? '🎾' : '⚽';
        return (
          <TouchableOpacity key={u._id} onPress={()=> toggleSelectUnit(u._id)} style={([styles.unitChip, sel && styles.unitChipActive, isBundle && {borderStyle:'dashed'}]).filter(Boolean)}> 
            <Text style={[styles.unitChipText, sel && {color:'#fff'}]}>{sportEmoji} {u.name || (u.label||u._id.slice(-4))}{isBundle? ' (B)': ''}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

export default React.memo(UnitsGrid);
