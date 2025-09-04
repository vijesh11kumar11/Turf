import React from 'react';
import Svg, { Path, Circle } from 'react-native-svg';

const SunriseIcon: React.FC<{ size?: number; color?: string }> = ({ size=16, color='#ffa726' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={12} cy={14} r={3} fill={color} />
    <Path d="M5 19h14M4 14h2M18 14h2M7 9l1.4 1.4M16 10.4L17.4 9M11 7h2" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
  </Svg>
);

export default SunriseIcon;
