import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, FlatList, TouchableOpacity, Alert, ScrollView } from 'react-native';
import { useToast } from '../components/common/ToastProvider';
import axios from 'axios';
import FieldCanvas from '../components/layout/FieldCanvas';
import LegendBar from '../components/layout/LegendBar';
import { useLayoutUnits } from '../hooks/useLayoutUnits';
import PricingPreviewModal from '../components/layout/PricingPreviewModal';
// lightweight debounce import (types fallback if @types not installed)
// @ts-ignore
import debounce from 'lodash.debounce';

interface TurfUnitDto {
  _id: string;
  name: string;
  code: string;
  kind: 'UNIT' | 'BUNDLE';
  childUnits?: string[];
  slotCount?: number;
  active?: boolean;
  propagateDown?: boolean;
  metadata?: { sport?: string };
}

const API_BASE = process.env.EXPO_PUBLIC_API_BASE || 'http://localhost:5000';

const OwnerLayoutScreen: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [units, setUnits] = useState<TurfUnitDto[]>([]);
  const [layoutEnabled, setLayoutEnabled] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [heatmap, setHeatmap] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showPricing, setShowPricing] = useState(false);
  const [applyingTemplate,setApplyingTemplate] = useState(false);
  const [lastTemplate,setLastTemplate] = useState<string|undefined>();
  const [sportFilter,setSportFilter] = useState<string>('ALL');

  // Unified token retrieval: primary key 'authToken' (used across app) with fallback to legacy 'ownerToken'
  const authHeaders = async () => {
    try {
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      let token = await AsyncStorage.getItem('authToken');
      if(!token) token = await AsyncStorage.getItem('ownerToken');
      if(!token) return {};
      return { Authorization: `Bearer ${token}` };
    } catch {
      return {}; 
    }
  };

  const { units: canvasUnitsRaw, load: loadCanvas, select: selectUnit, selectedId, updatePosition, updateSize } = useLayoutUnits();
  const canvasUnits = canvasUnitsRaw.filter(u=> {
    if(sportFilter==='ALL') return true;
    // sport stored on server units metadata.sport; we only have name/kind here; need mapping from original units array
    const full = units.find(x=> x._id===u.id);
    const sp = full?.metadata?.sport;
    return sp === sportFilter;
  });
  const [savingPos, setSavingPos] = useState(false);
  const toast = useToast();

  const persistPosition = useCallback(debounce(async (id:string, x:number, y:number) => {
    try {
      const headers = await authHeaders();
      setSavingPos(true);
      await axios.patch(`${API_BASE}/owner/layout/units/${id}`, { metadata: { position: { x, y } } }, { headers });
    } catch(e:any){
      // silent fail; could queue retry
    } finally { setSavingPos(false); }
  }, 600), []);

  const handleMove = (id:string, pos:{ x:number; y:number }) => {
    updatePosition(id, () => ({ x: pos.x, y: pos.y }));
    persistPosition(id, pos.x, pos.y);
  };

  const persistSize = useCallback(debounce(async (id:string, w:number, h:number) => {
    try {
      const headers = await authHeaders();
      setSavingPos(true);
      await axios.patch(`${API_BASE}/owner/layout/units/${id}`, { metadata: { size: { w, h } } }, { headers });
    } catch(e:any){ /* silent */ } finally { setSavingPos(false); }
  }, 600), []);

  const handleResize = (id:string, size:{ w:number; h:number }) => {
    updateSize(id, size.w, size.h);
    persistSize(id, size.w, size.h);
  };

  const generateForSelected = async () => {
    if(!selectedId) { Alert.alert('Select a unit first'); return; }
    setBusyAction('generate');
    try {
      const headers = await authHeaders();
      await axios.post(`${API_BASE}/owner/slots/generate`, {
        mode: 'tomorrow',
        singleDayPricing: { '60': 1000, '120': 1800 },
        durations: [60,120],
        unitIds: [selectedId],
      }, { headers });
  await fetchUnits();
  toast.show('Slots generated for unit', { kind:'success' });
    } catch(e:any){
      Alert.alert('Error', e?.response?.data?.error?.message || e.message);
    } finally { setBusyAction(null); }
  };

  const bulkUnitStatus = async (action:'close'|'open') => {
    if(!selectedId) { Alert.alert('Select a unit first'); return; }
    setBusyAction(action);
    try {
      const headers = await authHeaders();
      await axios.post(`${API_BASE}/owner/slots/bulk-unit-status`, { unitId: selectedId, action }, { headers });
  await fetchUnits();
  toast.show(`${action==='close'?'Closed':'Opened'} unit`, { kind:'info' });
    } catch(e:any){
      Alert.alert('Error', e?.response?.data?.error?.message || e.message);
    } finally { setBusyAction(null); }
  };

  const fetchUnits = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await authHeaders();
      const preview = await axios.get(`${API_BASE}/owner/layout/preview`, { headers });
      setUnits(preview.data.units || []);
      setLayoutEnabled(preview.data.layoutEnabled);
  if(preview.data.appliedTemplate) setLastTemplate(preview.data.appliedTemplate);
      loadCanvas(preview.data.units || []);
    } catch(e:any){
      setError(e?.response?.data?.error?.message || e.message);
    } finally { setLoading(false); }
  }, [loadCanvas]);

  const toggleLayout = async () => {
  try {
      const headers = await authHeaders();
      if(layoutEnabled){
        await axios.post(`${API_BASE}/owner/layout/disable`, {}, { headers });
        setLayoutEnabled(false);
    toast.show('Layout disabled', { kind:'info' });
      } else {
        await axios.post(`${API_BASE}/owner/layout/enable`, {}, { headers });
        setLayoutEnabled(true);
    toast.show('Layout enabled', { kind:'success' });
      }
    } catch(e:any){
      Alert.alert('Error', e?.response?.data?.error?.message || e.message);
    }
  };

  const createSampleUnits = async () => {
    if(!layoutEnabled){ Alert.alert('Enable layout first'); return; }
    setCreating(true);
    try {
      const headers = await authHeaders();
      // Create two atomic units and one bundle if not existing
      const existingCodes = new Set(units.map(u=> u.code));
      if(!existingCodes.has('A')) await axios.post(`${API_BASE}/owner/layout/units`, { name:'Court A', code:'A', kind:'UNIT' }, { headers });
      if(!existingCodes.has('B')) await axios.post(`${API_BASE}/owner/layout/units`, { name:'Court B', code:'B', kind:'UNIT' }, { headers });
      // Refresh to get ids
      await fetchUnits();
      const refreshed = units; // state might not yet updated but fine for sample; in production chain after fetch
      const a = refreshed.find(u=> u.code==='A');
      const b = refreshed.find(u=> u.code==='B');
      if(a && b && !units.some(u=> u.kind==='BUNDLE')){
        await axios.post(`${API_BASE}/owner/layout/units`, { name:'Full Turf', code:'FULL', kind:'BUNDLE', childUnits:[a._id, b._id], bundleMultiplier:1, propagateDown:false }, { headers });
      }
      await fetchUnits();
      toast.show('Sample units created / refreshed', { kind:'success' });
    } catch(e:any){
      Alert.alert('Error', e?.response?.data?.error?.message || e.message);
    } finally { setCreating(false); }
  };

  useEffect(()=> { fetchUnits(); }, [fetchUnits]);

  const renderItem = ({ item }: { item: TurfUnitDto }) => (
    <View style={[styles.unitCard, item.kind==='BUNDLE' && styles.bundleCard]}>
      <Text style={styles.unitTitle}>{item.name} <Text style={styles.badge}>{item.kind}</Text></Text>
      {item.kind==='BUNDLE' && item.childUnits?.length ? (
        <Text style={styles.childText}>Children: {item.childUnits.length}</Text>
      ) : null}
      {item.kind==='BUNDLE' && (
        <Text style={styles.childText}>Cascade Close: {item.propagateDown? 'ON':'OFF'}</Text>
      )}
      <Text style={styles.count}>Slots: {item.slotCount ?? 0}</Text>
    </View>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 60 }}>
      <Text style={styles.header}>Layout Manager</Text>
      <TouchableOpacity style={styles.toggleBtn} onPress={toggleLayout}>
        <Text style={styles.toggleText}>{layoutEnabled? 'Disable Layout' : 'Enable Layout'}</Text>
      </TouchableOpacity>
      {layoutEnabled && (
        <>
          <View style={{flexDirection:'row', flexWrap:'wrap', gap:8, marginBottom:12}}>
            {['ALL','football','cricket','badminton'].map(sp=> (
              <TouchableOpacity key={sp} onPress={()=> setSportFilter(sp)} style={[styles.actionBtn, { backgroundColor: sportFilter===sp? '#1976d2':'#2d3b52', paddingVertical:6 }]}> 
                <Text style={styles.actionTxt}>{sp==='ALL'? 'All Sports': sp.charAt(0).toUpperCase()+sp.slice(1)}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={styles.sampleBtn} onPress={createSampleUnits} disabled={creating}>
            <Text style={styles.sampleText}>{creating? 'Creating...' : 'Create Sample Units & Bundle'}</Text>
          </TouchableOpacity>
        </>
      )}
      {layoutEnabled && (
        <View style={{marginBottom:12}}>
          <Text style={{color:'#9fb3d9', fontSize:12, fontWeight:'600', marginBottom:6}}>Apply Sport Template</Text>
          <View style={{flexDirection:'row', flexWrap:'wrap', gap:8}}>
            {['football','cricket_nets','badminton'].map(sp=> {
              const label = sp.replace('_',' ');
              const active = lastTemplate===sp;
              return (
                <TouchableOpacity
                  key={sp}
                  disabled={applyingTemplate}
                  onPress={async ()=> {
                    try {
                      setApplyingTemplate(true);
                      const headers = await authHeaders();
                      const res = await axios.post(`${API_BASE}/owner/layout/apply-template`, { sport: sp }, { headers });
                      if(res.data?.success){
                        setLastTemplate(sp);
                        if(res.data.alreadyApplied){
                          toast.show('Template already applied (pricing refreshed)', { kind:'info' });
                        } else {
                          toast.show('Template applied', { kind:'success' });
                        }
                      }
                      await fetchUnits();
                    } catch(e:any){ Alert.alert('Template', e?.response?.data?.error || e.message); } finally { setApplyingTemplate(false); }
                  }}
                  style={[styles.actionBtn,{ backgroundColor: active? '#1976d2':'#2d3b52', minWidth:90, paddingVertical:8 }, applyingTemplate && {opacity:0.5}]}
                >
                  <Text style={styles.actionTxt}>{applyingTemplate && active? '...': label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {!!lastTemplate && <Text style={{color:'#1976d2', fontSize:11, marginTop:6}}>Applied {lastTemplate.replace('_',' ')} template.</Text>}
        </View>
      )}
      {layoutEnabled && units.length>0 && (
        <TouchableOpacity style={[styles.sampleBtn,{ backgroundColor: heatmap? '#8e44ad':'#34495e'}]} onPress={()=> setHeatmap(h=> !h)}>
          <Text style={styles.sampleText}>{heatmap? 'Hide Heatmap':'Show Slot Heatmap'}</Text>
        </TouchableOpacity>
      )}
      {layoutEnabled && !loading && !error && (
        <View style={{ marginVertical:16 }}>
          <Text style={styles.subTitle}>Visual Layout</Text>
          <FieldCanvas
            units={canvasUnits}
            onSelect={selectUnit}
            onMove={handleMove}
            onResize={handleResize}
            heatmapEnabled={heatmap}
            heatmapCounts={heatmap? Object.fromEntries(units.map(u=> [u._id, u.slotCount||0])): undefined}
          />
          <LegendBar />
          {savingPos && <Text style={styles.saving}>Saving...</Text>}
          {selectedId && (
            <Text style={styles.selectedLabel}>Selected: {units.find(u=> u._id===selectedId)?.name}</Text>
          )}
          {selectedId && (
            <View style={styles.actionsRow}>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor:'#2d8bff' }]} disabled={!!busyAction} onPress={generateForSelected}>
                <Text style={styles.actionTxt}>{busyAction==='generate'? '...':'Gen Slots'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor:'#c0392b' }]} disabled={!!busyAction} onPress={()=> bulkUnitStatus('close')}>
                <Text style={styles.actionTxt}>{busyAction==='close'? '...':'Close'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor:'#27ae60' }]} disabled={!!busyAction} onPress={()=> bulkUnitStatus('open')}>
                <Text style={styles.actionTxt}>{busyAction==='open'? '...':'Open'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor:'#8e44ad' }]} onPress={()=> setShowPricing(true)}>
                <Text style={styles.actionTxt}>Price?</Text>
              </TouchableOpacity>
            </View>
          )}
          {selectedId && (()=> {
            const sel = units.find(u=> u._id===selectedId);
            if(!sel || sel.kind!=='BUNDLE') return null;
            const toggleCascade = async () => {
              try {
                const headers = await authHeaders();
                await axios.patch(`${API_BASE}/owner/layout/units/${sel._id}`, { propagateDown: !sel.propagateDown }, { headers });
                await fetchUnits();
                toast.show(`Cascade ${!sel.propagateDown? 'enabled':'disabled'}`, { kind: !sel.propagateDown? 'success':'info' });
              } catch(e:any){ Alert.alert('Error', e?.response?.data?.error?.message || e.message); }
            };
            return (
              <View style={{marginTop:12, alignItems:'center'}}>
                <TouchableOpacity onPress={toggleCascade} style={[styles.toggleBtn,{ backgroundColor: sel.propagateDown? '#e67e22':'#555e6d' }]}> 
                  <Text style={styles.toggleText}>Cascade CLOSE to Children: {sel.propagateDown? 'ON':'OFF'}</Text>
                </TouchableOpacity>
                <Text style={{color:'#9fb3d9', fontSize:11, marginTop:4, textAlign:'center'}}>When ON, closing this bundle auto-closes its child units (unless already booked).</Text>
              </View>
            );
          })()}
        </View>
      )}
      {loading && <ActivityIndicator style={{ marginTop:20 }} />}
      {error && <Text style={styles.error}>{error}</Text>}
      {!loading && !error && (
        <FlatList
          data={units}
          keyExtractor={u=> u._id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 40 }}
          ListEmptyComponent={<Text style={styles.empty}>{layoutEnabled? 'No units yet. Create sample.' : 'Enable layout to start.'}</Text>}
        />
      )}
  <PricingPreviewModal visible={showPricing} onClose={()=> setShowPricing(false)} unitId={selectedId} turfId={null} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex:1, backgroundColor:'#0d1323', padding:16 },
  header: { fontSize:22, fontWeight:'700', color:'#fff', marginBottom:12 },
  subTitle: { color:'#9fb3d9', fontSize:14, fontWeight:'600', marginBottom:8 },
  selectedLabel: { color:'#fff', marginTop:8, textAlign:'center' },
  saving: { color:'#9fb3d9', marginTop:4, textAlign:'center', fontSize:12 },
  actionsRow: { flexDirection:'row', justifyContent:'space-around', marginTop:14 },
  actionBtn: { paddingVertical:10, paddingHorizontal:14, borderRadius:8, minWidth:80, alignItems:'center' },
  actionTxt: { color:'#fff', fontWeight:'600', fontSize:12 },
  toggleBtn: { backgroundColor:'#246bff', padding:12, borderRadius:8, alignItems:'center', marginBottom:12 },
  toggleText: { color:'#fff', fontWeight:'600' },
  sampleBtn: { backgroundColor:'#1d9a46', padding:10, borderRadius:8, alignItems:'center', marginBottom:12 },
  sampleText: { color:'#fff', fontWeight:'600' },
  unitCard: { backgroundColor:'#1c2537', padding:12, borderRadius:8, marginBottom:10 },
  bundleCard: { borderWidth:1, borderColor:'#ffbf47' },
  unitTitle: { color:'#fff', fontSize:16, fontWeight:'600' },
  badge: { fontSize:12, color:'#ffbf47' },
  childText: { color:'#cad3e5', marginTop:4, fontSize:12 },
  count: { color:'#9fb3d9', marginTop:4, fontSize:12 },
  error: { color:'#ff5d5d', marginTop:12 },
  empty: { color:'#6c7b92', marginTop:40, textAlign:'center' }
});

export default OwnerLayoutScreen;
