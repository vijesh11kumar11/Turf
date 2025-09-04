import React from 'react';
import Svg, { Path } from 'react-native-svg';

const OffPeakIcon: React.FC<{ size?: number; color?: string }> = ({ size=16, color='#90caf9' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 6v6l4 2" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" stroke={color} strokeWidth={2} opacity={0.4} />
  </Svg>
);

export default OffPeakIcon;
