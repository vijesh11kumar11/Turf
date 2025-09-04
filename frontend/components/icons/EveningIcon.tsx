import React from 'react';
import Svg, { Path, Circle } from 'react-native-svg';

const EveningIcon: React.FC<{ size?: number; color?: string }> = ({ size=16, color='#ffb300' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={15} cy={10} r={4} fill={color} opacity={0.4} />
    <Path d="M3 18c2-2 5-3 9-3s7 1 9 3" stroke={color} strokeWidth={2} strokeLinecap="round" opacity={0.8} />
  </Svg>
);

export default EveningIcon;
