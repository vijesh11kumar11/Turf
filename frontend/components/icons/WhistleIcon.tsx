import React from 'react';
import Svg, { Path, Circle } from 'react-native-svg';

const WhistleIcon: React.FC<{ size?: number; color?: string }> = ({ size=18, color='#ffffff' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 12a6 6 0 0 1 6-6h4.2a2 2 0 0 1 1.7.9l1.3 2A2 2 0 0 1 18 11h-5.2a3.8 3.8 0 1 0 0 2H18a4 4 0 0 0 3.4-6.1l-1.3-2A4 4 0 0 0 14.2 3H10a9 9 0 1 0 9 9h-2a7 7 0 1 1-14 0Z" fill={color} />
    <Circle cx={10} cy={12} r={1.7} fill="#102033" />
  </Svg>
);

export default WhistleIcon;
