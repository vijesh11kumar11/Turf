import React from 'react';
import Svg, { Rect, Line, Circle } from 'react-native-svg';

const FloodlightIcon: React.FC<{ size?: number; color?: string }> = ({ size=18, color='#ffffff' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x={9} y={9} width={6} height={11} fill={color} opacity={0.35} />
    <Line x1={12} y1={3} x2={12} y2={9} stroke={color} strokeWidth={2} />
    {[ -6, -2, 2, 6 ].map((dx,i)=> (
      <Circle key={i} cx={12+dx} cy={3} r={2} fill={color} />
    ))}
  </Svg>
);

export default FloodlightIcon;
