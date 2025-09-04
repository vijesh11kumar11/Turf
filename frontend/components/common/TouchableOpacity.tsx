import React from 'react';
import { Pressable, ViewStyle } from 'react-native';

// Lightweight shim to migrate away from deprecated TouchableOpacity while keeping same name in code.
// Internally uses Pressable and applies a pressed opacity effect. Accepts activeOpacity prop for backward compatibility.
export interface TouchableOpacityProps extends Omit<React.ComponentProps<typeof Pressable>, 'style'> {
  activeOpacity?: number;
  // Accept extremely loose style typing (booleans/null filtered out) to allow legacy arrays like [styleA, condition && styleB]
  style?: any;
}

const TouchableOpacity: React.FC<TouchableOpacityProps> = ({ activeOpacity = 0.6, style, children, ...rest }) => {
  return (
    <Pressable
      {...rest}
      style={(state) => {
        let baseStyle = typeof style === 'function' ? style(state) : style;
        if(Array.isArray(baseStyle)) baseStyle = baseStyle.filter(Boolean); // drop falsy
        const pressedStyle = state.pressed ? { opacity: activeOpacity } : null;
        return Array.isArray(baseStyle) ? [...baseStyle, pressedStyle] : [baseStyle, pressedStyle];
      }}
    >
      {children}
    </Pressable>
  );
};

export default TouchableOpacity;
