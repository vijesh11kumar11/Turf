import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

const UnlockIcon: React.FC<{ size?: number; color?: string }> = ({ size=16, color='#ffffff' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x={5} y={11} width={14} height={9} rx={2} stroke={color} strokeWidth={2} fill={color} opacity={0.15} />
    <Path d="M9 11V8a4 4 0 1 1 8 0" stroke={color} strokeWidth={2} />
    <Path d="M12 14v3" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

export default UnlockIcon;
