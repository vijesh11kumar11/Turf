import React from 'react';
import { View, StyleProp, ViewStyle } from 'react-native';
import Svg, { Rect, Line, Circle } from 'react-native-svg';

export interface MiniPitchProps {
  width?: number;
  height?: number;
  style?: StyleProp<ViewStyle>;
  overlayColor?: string; // translucent status tint (e.g. closed / pending)
  dim?: boolean; // reduce opacity when not selected
}

// Simple scalable 2D football pitch (100x60 viewBox) with center line, circle, two boxes
const MiniPitch: React.FC<MiniPitchProps> = ({ width=70, height=46, style, overlayColor, dim }) => {
  return (
    <View style={[{ width, height, position:'relative' }, style]}> 
      <Svg width="100%" height="100%" viewBox="0 0 100 60">
        <Rect x={1} y={1} width={98} height={58} rx={4} stroke="#fff" strokeWidth={2} fill={dim? '#0b4d28':'#0d602f'} />
        <Line x1={50} y1={1} x2={50} y2={59} stroke="#fff" strokeWidth={2} />
        <Circle cx={50} cy={30} r={7.5} stroke="#fff" strokeWidth={2} fill="none" />
        {/* Left penalty box */}
        <Rect x={1} y={13} width={18} height={34} stroke="#fff" strokeWidth={2} fill="none" />
        {/* Right penalty box */}
        <Rect x={81} y={13} width={18} height={34} stroke="#fff" strokeWidth={2} fill="none" />
      </Svg>
      {!!overlayColor && (
        <View style={{position:'absolute', top:0, left:0, right:0, bottom:0, backgroundColor:overlayColor, borderRadius:6}} />
      )}
    </View>
  );
};

export default MiniPitch;