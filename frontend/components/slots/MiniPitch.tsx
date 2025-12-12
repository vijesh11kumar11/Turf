import React from 'react';
import { View, StyleProp, ViewStyle } from 'react-native';
import Svg, { Rect, Line, Circle } from 'react-native-svg';

export interface MiniPitchProps {
  width?: number;
  height?: number;
  style?: StyleProp<ViewStyle>;
  overlayColor?: string; // translucent status tint (e.g. closed / pending)
  dim?: boolean; // reduce opacity when not selected
  sportType?: string; // 'football', 'basketball', 'cricket', 'badminton', 'golf', etc.
}

// Scalable 2D sport field/court visualization
const MiniPitch: React.FC<MiniPitchProps> = ({ width=70, height=46, style, overlayColor, dim, sportType='football' }) => {
  const normalizedSport = (sportType || 'football').toLowerCase();
  
  // Color scheme based on sport
  const getColors = () => {
    switch(normalizedSport) {
      case 'basketball':
        return { bg: dim ? '#8B4513' : '#A0522D', stroke: '#fff' }; // Brown court
      case 'cricket':
        return { bg: dim ? '#0b4d28' : '#0d602f', stroke: '#fff' }; // Green pitch
      case 'badminton':
        return { bg: dim ? '#2d5f8f' : '#3a7bc8', stroke: '#fff' }; // Blue court
      case 'tennis':
        return { bg: dim ? '#8B4513' : '#A0522D', stroke: '#fff' }; // Clay/brown
      case 'volleyball':
        return { bg: dim ? '#c19a6b' : '#D2B48C', stroke: '#fff' }; // Sand/tan
      case 'hockey':
        return { bg: dim ? '#0b4d28' : '#0d602f', stroke: '#fff' }; // Green turf
      case 'golf':
        return { bg: dim ? '#0b4d28' : '#0d602f', stroke: '#fff' }; // Green
      case 'swimming':
      case 'swimming_pool':
        return { bg: dim ? '#1e5f8f' : '#2e7fc8', stroke: '#fff' }; // Blue water
      default: // football
        return { bg: dim ? '#0b4d28' : '#0d602f', stroke: '#fff' };
    }
  };

  const colors = getColors();

  // Render sport-specific field/court layout
  const renderSportField = () => {
    switch(normalizedSport) {
      case 'basketball':
        return (
          <>
            <Rect x={1} y={1} width={98} height={58} rx={4} stroke={colors.stroke} strokeWidth={2} fill={colors.bg} />
            {/* Center circle */}
            <Circle cx={50} cy={30} r={7} stroke={colors.stroke} strokeWidth={2} fill="none" />
            {/* Left hoop */}
            <Circle cx={8} cy={30} r={3} stroke={colors.stroke} strokeWidth={2} fill="none" />
            <Line x1={1} y1={30} x2={8} y2={30} stroke={colors.stroke} strokeWidth={2} />
            {/* Right hoop */}
            <Circle cx={92} cy={30} r={3} stroke={colors.stroke} strokeWidth={2} fill="none" />
            <Line x1={92} y1={30} x2={99} y2={30} stroke={colors.stroke} strokeWidth={2} />
            {/* Three-point arcs */}
            <Circle cx={8} cy={30} r={15} stroke={colors.stroke} strokeWidth={1.5} fill="none" />
            <Circle cx={92} cy={30} r={15} stroke={colors.stroke} strokeWidth={1.5} fill="none" />
          </>
        );
      
      case 'cricket':
        return (
          <>
            <Rect x={1} y={1} width={98} height={58} rx={4} stroke={colors.stroke} strokeWidth={2} fill={colors.bg} />
            {/* Pitch (center rectangle) */}
            <Rect x={35} y={15} width={30} height={30} stroke={colors.stroke} strokeWidth={2} fill="#8B7355" />
            {/* Wickets */}
            <Line x1={40} y1={25} x2={40} y2={35} stroke={colors.stroke} strokeWidth={3} />
            <Line x1={60} y1={25} x2={60} y2={35} stroke={colors.stroke} strokeWidth={3} />
            {/* Boundary circle */}
            <Circle cx={50} cy={30} r={25} stroke={colors.stroke} strokeWidth={1.5} fill="none" />
          </>
        );
      
      case 'badminton':
      case 'tennis':
        return (
          <>
            <Rect x={1} y={1} width={98} height={58} rx={4} stroke={colors.stroke} strokeWidth={2} fill={colors.bg} />
            {/* Net (center line) */}
            <Line x1={50} y1={1} x2={50} y2={59} stroke={colors.stroke} strokeWidth={2} />
            {/* Service boxes */}
            <Line x1={1} y1={18} x2={99} y2={18} stroke={colors.stroke} strokeWidth={1.5} />
            <Line x1={1} y1={42} x2={99} y2={42} stroke={colors.stroke} strokeWidth={1.5} />
            <Line x1={25} y1={1} x2={25} y2={59} stroke={colors.stroke} strokeWidth={1.5} />
            <Line x1={75} y1={1} x2={75} y2={59} stroke={colors.stroke} strokeWidth={1.5} />
          </>
        );
      
      case 'volleyball':
        return (
          <>
            <Rect x={1} y={1} width={98} height={58} rx={4} stroke={colors.stroke} strokeWidth={2} fill={colors.bg} />
            {/* Net */}
            <Line x1={50} y1={1} x2={50} y2={59} stroke={colors.stroke} strokeWidth={3} />
            {/* Attack lines */}
            <Line x1={35} y1={1} x2={35} y2={59} stroke={colors.stroke} strokeWidth={1.5} strokeDasharray="3,3" />
            <Line x1={65} y1={1} x2={65} y2={59} stroke={colors.stroke} strokeWidth={1.5} strokeDasharray="3,3" />
          </>
        );
      
      case 'hockey':
        return (
          <>
            <Rect x={1} y={1} width={98} height={58} rx={4} stroke={colors.stroke} strokeWidth={2} fill={colors.bg} />
            {/* Center line */}
            <Line x1={50} y1={1} x2={50} y2={59} stroke={colors.stroke} strokeWidth={2} />
            <Circle cx={50} cy={30} r={7} stroke={colors.stroke} strokeWidth={2} fill="none" />
            {/* Goals & D-areas */}
            <Rect x={1} y={20} width={12} height={20} stroke={colors.stroke} strokeWidth={2} fill="none" />
            <Rect x={87} y={20} width={12} height={20} stroke={colors.stroke} strokeWidth={2} fill="none" />
            <Circle cx={13} cy={30} r={12} stroke={colors.stroke} strokeWidth={2} fill="none" />
            <Circle cx={87} cy={30} r={12} stroke={colors.stroke} strokeWidth={2} fill="none" />
          </>
        );
      
      case 'golf':
        return (
          <>
            <Rect x={1} y={1} width={98} height={58} rx={4} stroke={colors.stroke} strokeWidth={2} fill={colors.bg} />
            {/* Flag/hole */}
            <Circle cx={50} cy={30} r={4} stroke={colors.stroke} strokeWidth={2} fill="#fff" />
            <Line x1={50} y1={26} x2={50} y2={10} stroke={colors.stroke} strokeWidth={2} />
            {/* Bunkers (sand traps) */}
            <Circle cx={25} cy={20} r={8} stroke={colors.stroke} strokeWidth={1.5} fill="#D2B48C" />
            <Circle cx={75} cy={40} r={8} stroke={colors.stroke} strokeWidth={1.5} fill="#D2B48C" />
          </>
        );
      
      case 'swimming':
      case 'swimming_pool':
        return (
          <>
            <Rect x={1} y={1} width={98} height={58} rx={4} stroke={colors.stroke} strokeWidth={2} fill={colors.bg} />
            {/* Pool lanes */}
            <Line x1={1} y1={15} x2={99} y2={15} stroke={colors.stroke} strokeWidth={1} />
            <Line x1={1} y1={25} x2={99} y2={25} stroke={colors.stroke} strokeWidth={1} />
            <Line x1={1} y1={35} x2={99} y2={35} stroke={colors.stroke} strokeWidth={1} />
            <Line x1={1} y1={45} x2={99} y2={45} stroke={colors.stroke} strokeWidth={1} />
          </>
        );
      
      default: // football
        return (
          <>
            <Rect x={1} y={1} width={98} height={58} rx={4} stroke={colors.stroke} strokeWidth={2} fill={colors.bg} />
            <Line x1={50} y1={1} x2={50} y2={59} stroke={colors.stroke} strokeWidth={2} />
            <Circle cx={50} cy={30} r={7.5} stroke={colors.stroke} strokeWidth={2} fill="none" />
            {/* Left penalty box */}
            <Rect x={1} y={13} width={18} height={34} stroke={colors.stroke} strokeWidth={2} fill="none" />
            {/* Right penalty box */}
            <Rect x={81} y={13} width={18} height={34} stroke={colors.stroke} strokeWidth={2} fill="none" />
          </>
        );
    }
  };

  return (
    <View style={[{ width, height, position:'relative' }, style]}> 
      <Svg width="100%" height="100%" viewBox="0 0 100 60">
        {renderSportField()}
      </Svg>
      {!!overlayColor && (
        <View style={{position:'absolute', top:0, left:0, right:0, bottom:0, backgroundColor:overlayColor, borderRadius:6}} />
      )}
    </View>
  );
};

export default MiniPitch;