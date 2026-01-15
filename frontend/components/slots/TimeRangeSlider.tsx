import React, { useState, useRef } from 'react';
import { View, Text, TextInput, Platform, PanResponder } from 'react-native';
import TouchableOpacity from '../common/TouchableOpacity';

interface TimeRange {
  id: string;
  startTime: string; // "06:00"
  endTime: string; // "11:00"
  price: number;
}

interface TimeRangeSliderProps {
  type: 'weekdays' | 'weekend';
  onSave: (ranges: TimeRange[], showInTimeline: boolean) => void;
  onClose: () => void;
  existingRanges?: TimeRange[];
}

const TimeRangeSlider: React.FC<TimeRangeSliderProps> = ({ type, onSave, onClose, existingRanges = [] }) => {
  const [startTime, setStartTime] = useState('06:00');
  const [endTime, setEndTime] = useState('11:00');
  const [price, setPrice] = useState('');
  const [ranges, setRanges] = useState<TimeRange[]>([]);
  const [standardPrice, setStandardPrice] = useState('');
  const [showOverlapWarning, setShowOverlapWarning] = useState(false);
  const [overlapDetails, setOverlapDetails] = useState<any>(null);
  const [editingRangeId, setEditingRangeId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  
  // Load existing ranges on mount
  React.useEffect(() => {
    if(existingRanges && existingRanges.length > 0){
      console.log('📥 Loading existing ranges into slider:', existingRanges);
      setRanges(existingRanges);
    }
  }, []);
  
  // Slider state
  const sliderRef = useRef<any>(null);
  const [sliderWidth, setSliderWidth] = useState(400);
  const [startPercent, setStartPercent] = useState(25); // 6 AM = 25% of day
  const [endPercent, setEndPercent] = useState(45.83); // 11 AM = 45.83% of day

  // Convert time string to minutes from midnight
  const timeToMinutes = (time: string): number => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  };

  // Convert minutes to time string
  const minutesToTime = (minutes: number): string => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
  };
  
  // Convert percent to time and update input
  const percentToTime = (percent: number): string => {
    const minutes = Math.floor((percent / 100) * 24 * 60);
    return minutesToTime(minutes);
  };
  
  // Update times when slider moves
  React.useEffect(() => {
    setStartTime(percentToTime(startPercent));
    setEndTime(percentToTime(endPercent));
  }, [startPercent, endPercent]);
  
  // Update slider when time inputs change
  const updateStartFromInput = (time: string) => {
    setStartTime(time);
    const minutes = timeToMinutes(time);
    const percent = (minutes / (24 * 60)) * 100;
    setStartPercent(Math.max(0, Math.min(percent, endPercent - 1)));
  };
  
  const updateEndFromInput = (time: string) => {
    setEndTime(time);
    const minutes = timeToMinutes(time);
    const percent = (minutes / (24 * 60)) * 100;
    setEndPercent(Math.max(startPercent + 1, Math.min(percent, 100)));
  };

  // Check for overlaps
  const checkOverlap = (newStart: string, newEnd: string): TimeRange | null => {
    const newStartMin = timeToMinutes(newStart);
    const newEndMin = timeToMinutes(newEnd);

    for (const range of ranges) {
      const rangeStartMin = timeToMinutes(range.startTime);
      const rangeEndMin = timeToMinutes(range.endTime);

      // Check if ranges overlap
      if (newStartMin < rangeEndMin && newEndMin > rangeStartMin) {
        return range;
      }
    }
    return null;
  };

  const handleAddRange = () => {
    if (!price) {
      alert('Please enter a price');
      return;
    }

    const overlap = checkOverlap(startTime, endTime);
    if (overlap) {
      setOverlapDetails({
        existingRange: overlap,
        newStart: startTime,
        newEnd: endTime,
        newPrice: price
      });
      setShowOverlapWarning(true);
      return;
    }

    const newRange: TimeRange = {
      id: Date.now().toString(),
      startTime,
      endTime,
      price: parseFloat(price)
    };

    setRanges([...ranges, newRange]);
    setPrice('');
  };

  const confirmOverlapReplace = () => {
    if (!overlapDetails) return;

    // Remove overlapping range
    const updatedRanges = ranges.filter(r => r.id !== overlapDetails.existingRange.id);
    
    // Add new range
    const newRange: TimeRange = {
      id: Date.now().toString(),
      startTime: overlapDetails.newStart,
      endTime: overlapDetails.newEnd,
      price: parseFloat(overlapDetails.newPrice)
    };

    setRanges([...updatedRanges, newRange]);
    setShowOverlapWarning(false);
    setOverlapDetails(null);
    setPrice('');
  };

  const handleSetStandardPrice = () => {
    if (!standardPrice) {
      alert('Please enter standard price');
      return;
    }

    if (ranges.length > 0) {
      if (confirm('Setting standard price will remove all custom ranges. Continue?')) {
        const standardRange: TimeRange = {
          id: 'standard',
          startTime: '00:00',
          endTime: '23:30',
          price: parseFloat(standardPrice)
        };
        setRanges([standardRange]);
        setStandardPrice('');
      }
    } else {
      const standardRange: TimeRange = {
        id: 'standard',
        startTime: '00:00',
        endTime: '23:30',
        price: parseFloat(standardPrice)
      };
      setRanges([standardRange]);
      setStandardPrice('');
    }
  };

  const deleteRange = (id: string) => {
    setRanges(ranges.filter(r => r.id !== id));
  };
  
  const startEditRange = (range: TimeRange) => {
    setEditingRangeId(range.id);
    setEditPrice(range.price.toString());
  };
  
  const saveEditRange = (id: string) => {
    if (!editPrice || parseFloat(editPrice) <= 0) {
      alert('Please enter valid price');
      return;
    }
    
    setRanges(ranges.map(r => 
      r.id === id ? { ...r, price: parseFloat(editPrice) } : r
    ));
    setEditingRangeId(null);
    setEditPrice('');
  };
  
  const cancelEditRange = () => {
    setEditingRangeId(null);
    setEditPrice('');
  };

  const typeLabel = type === 'weekdays' ? 'Weekdays' : 'Weekend';

  return (
    <View style={{backgroundColor:'#0d2233', borderRadius:8, padding:16, borderWidth:1, borderColor:'#275372', marginTop:12}}>
      <View style={{flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom:12}}>
        <Text style={{fontSize:14, fontWeight:'700', color:'#e1f5fe'}}>⏰ {typeLabel} Pricing</Text>
        <TouchableOpacity onPress={onClose} style={{padding:4}}>
          <Text style={{fontSize:16, color:'#fff', fontWeight:'800'}}>✕</Text>
        </TouchableOpacity>
      </View>

      {/* Time Range Inputs */}
      <View style={{flexDirection:'row', gap:8, marginBottom:12}}>
        <View style={{flex:1}}>
          <Text style={{fontSize:10, color:'#90a4ae', marginBottom:4}}>Start Time</Text>
          <TextInput
            value={startTime}
            onChangeText={updateStartFromInput}
            placeholder="06:00"
            style={{backgroundColor:'#17364d', color:'#e1f5fe', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:10, paddingVertical:8}}
          />
        </View>
        <View style={{flex:1}}>
          <Text style={{fontSize:10, color:'#90a4ae', marginBottom:4}}>End Time</Text>
          <TextInput
            value={endTime}
            onChangeText={updateEndFromInput}
            placeholder="11:00"
            style={{backgroundColor:'#17364d', color:'#e1f5fe', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:10, paddingVertical:8}}
          />
        </View>
        <View style={{flex:1}}>
          <Text style={{fontSize:10, color:'#90a4ae', marginBottom:4}}>Price (₹)</Text>
          <TextInput
            value={price}
            onChangeText={setPrice}
            placeholder="400"
            keyboardType="numeric"
            style={{backgroundColor:'#17364d', color:'#e1f5fe', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:10, paddingVertical:8}}
          />
        </View>
      </View>

      {/* Draggable Range Slider */}
      <View style={{marginBottom:12}}>
        <View style={{flexDirection:'row', justifyContent:'space-between', marginBottom:8}}>
          <Text style={{fontSize:10, color:'#90caf9'}}>12:00 AM</Text>
          <Text style={{fontSize:10, color:'#90caf9'}}>11:30 PM</Text>
        </View>
        
        <View 
          ref={sliderRef}
          onLayout={(e) => setSliderWidth(e.nativeEvent.layout.width)}
          style={{height:50, position:'relative', marginBottom:20}}
        >
          {/* Track background */}
          <View style={{position:'absolute', top:20, left:0, right:0, height:10, backgroundColor:'#17364d', borderRadius:5}} />
          
          {/* Saved ranges visualization */}
          {ranges.map(range => {
            const startPct = (timeToMinutes(range.startTime) / (24 * 60)) * 100;
            const endPct = (timeToMinutes(range.endTime) / (24 * 60)) * 100;
            return (
              <View
                key={range.id}
                style={{
                  position:'absolute',
                  top:20,
                  left:`${startPct}%`,
                  width:`${endPct - startPct}%`,
                  height:10,
                  backgroundColor:'#2e7d32',
                  opacity:0.7,
                  borderRadius:5
                }}
              />
            );
          })}
          
          {/* Active range selection */}
          <View
            style={{
              position:'absolute',
              top:20,
              left:`${startPercent}%`,
              width:`${endPercent - startPercent}%`,
              height:10,
              backgroundColor:'#1976d2',
              borderRadius:5
            }}
          />
          
          {/* Start handle */}
          <View
            style={{
              position:'absolute',
              top:10,
              left:`${startPercent}%`,
              marginLeft:-15,
              width:30,
              height:30,
              backgroundColor:'#1976d2',
              borderRadius:15,
              borderWidth:3,
              borderColor:'#fff',
              justifyContent:'center',
              alignItems:'center'
            }}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderMove={(e) => {
              if(sliderRef.current){
                const touch = e.nativeEvent.touches[0];
                const rect = sliderRef.current.getBoundingClientRect?.() || {left: 0, width: sliderWidth};
                const x = touch.pageX - rect.left;
                const percent = Math.max(0, Math.min((x / sliderWidth) * 100, endPercent - 1));
                setStartPercent(percent);
              }
            }}
          />
          
          {/* End handle */}
          <View
            style={{
              position:'absolute',
              top:10,
              left:`${endPercent}%`,
              marginLeft:-15,
              width:30,
              height:30,
              backgroundColor:'#1976d2',
              borderRadius:15,
              borderWidth:3,
              borderColor:'#fff',
              justifyContent:'center',
              alignItems:'center'
            }}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderMove={(e) => {
              if(sliderRef.current){
                const touch = e.nativeEvent.touches[0];
                const rect = sliderRef.current.getBoundingClientRect?.() || {left: 0, width: sliderWidth};
                const x = touch.pageX - rect.left;
                const percent = Math.max(startPercent + 1, Math.min((x / sliderWidth) * 100, 100));
                setEndPercent(percent);
              }
            }}
          />
          
          {/* Price tooltip */}
          {price && (
            <View style={{
              position:'absolute',
              top:-20,
              left:`${(startPercent + endPercent) / 2}%`,
              marginLeft:-30,
              backgroundColor:'#1976d2',
              paddingHorizontal:12,
              paddingVertical:6,
              borderRadius:6
            }}>
              <Text style={{color:'#fff', fontSize:11, fontWeight:'700'}}>₹{price}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Add Range Button */}
      <TouchableOpacity
        onPress={handleAddRange}
        style={{backgroundColor:'#1976d2', paddingVertical:10, borderRadius:6, alignItems:'center', marginBottom:12}}
      >
        <Text style={{color:'#fff', fontWeight:'700'}}>+ Add Time Range</Text>
      </TouchableOpacity>

      {/* Standard Price Option */}
      <View style={{borderTopWidth:1, borderTopColor:'#275372', paddingTop:12, marginBottom:12}}>
        <Text style={{fontSize:11, fontWeight:'600', color:'#90caf9', marginBottom:8}}>Or set standard price for all slots:</Text>
        <View style={{flexDirection:'row', gap:8}}>
          <TextInput
            value={standardPrice}
            onChangeText={setStandardPrice}
            placeholder="₹ Standard Price"
            keyboardType="numeric"
            placeholderTextColor="#5d7b91"
            style={{flex:1, backgroundColor:'#17364d', color:'#e1f5fe', borderColor:'#275372', borderWidth:1, borderRadius:6, paddingHorizontal:10, paddingVertical:8}}
          />
          <TouchableOpacity
            onPress={handleSetStandardPrice}
            style={{backgroundColor:'#2e7d32', paddingHorizontal:16, paddingVertical:8, borderRadius:6}}
          >
            <Text style={{color:'#fff', fontWeight:'700', fontSize:11}}>Set Standard</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Saved Ranges List */}
      {ranges.length > 0 && (
        <View style={{borderTopWidth:1, borderTopColor:'#275372', paddingTop:12}}>
          <Text style={{fontSize:11, fontWeight:'600', color:'#e1f5fe', marginBottom:8}}>Saved Ranges:</Text>
          {ranges.map(range => (
            <View key={range.id} style={{backgroundColor:'#17364d', padding:10, borderRadius:6, marginBottom:6}}>
              {editingRangeId === range.id ? (
                /* Edit Mode */
                <View style={{flexDirection:'row', alignItems:'center', gap:8}}>
                  <Text style={{color:'#e1f5fe', fontSize:11}}>
                    {range.startTime} - {range.endTime}:
                  </Text>
                  <TextInput
                    value={editPrice}
                    onChangeText={setEditPrice}
                    placeholder="Price"
                    keyboardType="numeric"
                    style={{
                      flex:1,
                      backgroundColor:'#0d2233',
                      color:'#e1f5fe',
                      padding:6,
                      borderRadius:4,
                      borderWidth:1,
                      borderColor:'#275372',
                      fontSize:11
                    }}
                  />
                  <TouchableOpacity onPress={() => saveEditRange(range.id)} style={{paddingHorizontal:8, paddingVertical:4, backgroundColor:'#2e7d32', borderRadius:4}}>
                    <Text style={{color:'#fff', fontWeight:'700', fontSize:10}}>Save</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={cancelEditRange} style={{paddingHorizontal:8, paddingVertical:4, backgroundColor:'#455a64', borderRadius:4}}>
                    <Text style={{color:'#fff', fontWeight:'700', fontSize:10}}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                /* View Mode */
                <View style={{flexDirection:'row', alignItems:'center', justifyContent:'space-between'}}>
                  <Text style={{color:'#e1f5fe', fontSize:11}}>
                    {range.startTime} - {range.endTime}: <Text style={{fontWeight:'700', color:'#90caf9'}}>₹{range.price}</Text>
                  </Text>
                  <View style={{flexDirection:'row', gap:8}}>
                    <TouchableOpacity onPress={() => startEditRange(range)} style={{padding:4}}>
                      <Text style={{color:'#64b5f6', fontWeight:'700'}}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => deleteRange(range.id)} style={{padding:4}}>
                      <Text style={{color:'#ef5350', fontWeight:'700'}}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          ))}
        </View>
      )}

      {/* Overlap Warning Modal */}
      {showOverlapWarning && overlapDetails && (
        <View style={{backgroundColor:'#fff3cd', borderColor:'#ffc107', borderWidth:2, borderRadius:8, padding:12, marginTop:12}}>
          <Text style={{fontSize:13, fontWeight:'700', color:'#856404', marginBottom:6}}>⚠️ Overlap Detected</Text>
          <Text style={{fontSize:11, color:'#856404', marginBottom:8}}>
            Time range {overlapDetails.newStart} - {overlapDetails.newEnd} overlaps with existing range {overlapDetails.existingRange.startTime} - {overlapDetails.existingRange.endTime} (₹{overlapDetails.existingRange.price}).
            {'\n\n'}Do you want to replace the existing range?
          </Text>
          <View style={{flexDirection:'row', gap:8}}>
            <TouchableOpacity onPress={confirmOverlapReplace} style={{flex:1, paddingVertical:8, backgroundColor:'#856404', borderRadius:6, alignItems:'center'}}>
              <Text style={{fontSize:11, fontWeight:'600', color:'#fff'}}>Replace</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowOverlapWarning(false)} style={{flex:1, paddingVertical:8, backgroundColor:'#17364d', borderRadius:6, alignItems:'center'}}>
              <Text style={{fontSize:11, fontWeight:'600', color:'#fff'}}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Save Buttons - Two options */}
      <View style={{flexDirection:'row', gap:8, marginTop:12}}>
        <TouchableOpacity
          onPress={() => onSave(ranges, false)}
          style={{flex:1, backgroundColor:'#455a64', paddingVertical:12, borderRadius:6, alignItems:'center'}}
        >
          <Text style={{color:'#fff', fontSize:13, fontWeight:'700'}}>✓ Save {typeLabel}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onSave(ranges, true)}
          style={{flex:1, backgroundColor:'#2e7d32', paddingVertical:12, borderRadius:6, alignItems:'center'}}
        >
          <Text style={{color:'#fff', fontSize:13, fontWeight:'700'}}>✓ Save + Show in Timeline</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default TimeRangeSlider;
