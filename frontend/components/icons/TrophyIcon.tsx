import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

const TrophyIcon: React.FC<{ size?: number; color?: string }> = ({ size=18, color='#ffffff' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M8 4h8v4a4 4 0 0 1-3 3.87V15h2a1 1 0 0 1 1 1v1H8v-1a1 1 0 0 1 1-1h2v-3.13A4 4 0 0 1 8 8V4Z" stroke={color} strokeWidth={1.6} fill={color} opacity={0.2} />
    <Path d="M6 4h12" stroke={color} strokeWidth={2} />
    <Path d="M6 4c0 3-1 5-3 5V7c1.2 0 1.7-1.2 2-3h1Zm12 0c0 3 1 5 3 5V7c-1.2 0-1.7-1.2-2-3h-1Z" fill={color} />
    <Rect x={9} y={17} width={6} height={2} fill={color} />
  </Svg>
);

export default TrophyIcon;
