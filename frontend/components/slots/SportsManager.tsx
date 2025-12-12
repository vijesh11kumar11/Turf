import React, { useState, useEffect } from 'react';
import { View, Text, Switch, TextInput, ActivityIndicator } from 'react-native';
import TouchableOpacity from '../common/TouchableOpacity';
import { api } from '../../services/api';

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
  onLoadLayoutUnits?: () => void;
}

interface Sport {
  _id: string;
  name: string;
  icon: string;
  active: boolean;
}

const SportsManager: React.FC<SportsManagerProps> = ({
  styles, layoutEnabled, layoutLoading,
  sportDisplayCounts, setSportDisplayCounts,
  showAddSport, setShowAddSport,
  optionalSportsAdded,
  includeBundles, setIncludeBundles,
  bundlePricingStrategy, setBundlePricingStrategy,
  sumMultiplier, setSumMultiplier,
  onLoadLayoutUnits
}) => {
  const [sports, setSports] = useState<Sport[]>([]);
  const [loadingSports, setLoadingSports] = useState(false);

  // Load sports from backend
  useEffect(() => {
    const loadSports = async () => {
      try {
        setLoadingSports(true);
        const res = await api.get('/owner/sports');
        if (res.data?.sports) {
          setSports(res.data.sports.filter((s: Sport) => s.active));
        }
      } catch (error) {
        console.error('Failed to load sports:', error);
      } finally {
        setLoadingSports(false);
      }
    };

    if (showAddSport) {
      loadSports();
    }
  }, [showAddSport]);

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
          <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center'}}>
            <Text style={{fontSize:13, fontWeight:'600', color:'#333'}}>Select Sports</Text>
            {loadingSports && <ActivityIndicator size="small" color="#1565c0" />}
          </View>
          
          {loadingSports ? (
            <Text style={{fontSize:12, color:'#666', textAlign:'center', padding:20}}>Loading sports...</Text>
          ) : sports.length === 0 ? (
            <Text style={{fontSize:12, color:'#666', textAlign:'center', padding:20}}>
              No sports configured. Add sports from Manage Sports page first.
            </Text>
          ) : (
            <View style={{flexDirection:'row', flexWrap:'wrap', gap:8}}>
              {sports.map(sport=> {
                const sportKey = sport.name.toLowerCase().replace(/\s+/g, '_');
                const added = !!sportDisplayCounts[sportKey];
                
                return (
                  <TouchableOpacity 
                    key={sport._id}
                    onPress={async ()=> {
                      if(!added){
                        const defaultCount = sport.name.toLowerCase().includes('pool') ? 1 : 2;
                        const count = parseInt(prompt(`Number of ${sport.name} units:`, String(defaultCount)) || '0');
                        console.log('Creating units:', { sportName: sport.name, sportId: sport._id, count });
                        if(count > 0) {
                          // Call backend to create units
                          try {
                            console.log('Calling API to create units...');
                            const response = await api.post('/owner/sports/create-units', {
                              sportId: sport._id,
                              count
                            });
                            console.log('API response:', response.data);
                            
                            if(response.data?.success) {
                              console.log('Units created successfully, updating display counts');
                              // Update display count to reflect actual units (existing + created)
                              const actualCount = response.data.units?.length || count;
                              const newCounts = {...sportDisplayCounts, [sportKey]: actualCount};
                              
                              // CRITICAL: Save sportDisplayCounts to backend BEFORE reloading
                              // Otherwise reloadLayoutUnits will overwrite our local changes
                              try {
                                await api.post('/owner/layout/sport-counts', { sportDisplayCounts: newCounts });
                                setSportDisplayCounts(newCounts);
                              } catch (saveError) {
                                console.error('Failed to save sportDisplayCounts:', saveError);
                              }
                              
                              // Reload layout units to show new units
                              if(onLoadLayoutUnits) {
                                console.log('Reloading layout units...');
                                await onLoadLayoutUnits();
                              }
                              const message = response.data.message || `Successfully created ${response.data.created} ${sport.name} units!`;
                              alert(message);
                            } else {
                              console.error('API returned error:', response.data);
                              alert(`Failed to create units: ${response.data?.error || 'Unknown error'}`);
                            }
                          } catch(error: any) {
                            console.error('API call failed:', error);
                            alert(`Error creating units: ${error.response?.data?.error || error.message}`);
                          }
                        }
                      } else {
                        // Remove sport
                        setSportDisplayCounts(c=> {
                          const updated = {...c};
                          delete updated[sportKey];
                          return updated;
                        });
                      }
                    }}
                    style={[
                      styles.modeBtnSmall,
                      {paddingHorizontal:16, paddingVertical:10},
                      added && {backgroundColor:'#2e7d32', borderColor:'#1b5e20'}
                    ]}
                  >
                    <Text style={[styles.modeBtnSmallText, added && {color:'#fff'}]}>
                      {sport.icon} {sport.name} {added && `(${sportDisplayCounts[sportKey]})`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
          
          <View style={{flexDirection:'row', justifyContent:'flex-end'}}>
            <TouchableOpacity onPress={()=> setShowAddSport(false)} style={styles.modeBtnSmall}>
              <Text style={styles.modeBtnSmallText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
};

export default React.memo(SportsManager);
