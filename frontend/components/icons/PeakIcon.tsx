import React from 'react';
import Svg, { Path, Polyline } from 'react-native-svg';

const PeakIcon: React.FC<{ size?: number; color?: string }> = ({ size=16, color='#ef5350' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3 18l6-8 4 5 4-6 4 9" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    <Polyline points="3,18 21,18" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

export default PeakIcon;
