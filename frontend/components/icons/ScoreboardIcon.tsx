import React from 'react';
import Svg, { Rect, Line, Text as SvgText } from 'react-native-svg';

const ScoreboardIcon: React.FC<{ size?: number; color?: string }> = ({ size=18, color='#ffffff' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x={2} y={4} width={20} height={14} rx={2} ry={2} stroke={color} strokeWidth={2} />
    <Line x1={12} y1={4} x2={12} y2={18} stroke={color} strokeWidth={1.5} strokeDasharray="3 2" />
    <SvgText x={7} y={14} fontSize={8} fill={color} fontWeight="600" textAnchor="middle">60</SvgText>
    <SvgText x={17} y={14} fontSize={8} fill={color} fontWeight="600" textAnchor="middle">₹</SvgText>
  </Svg>
);

export default ScoreboardIcon;
