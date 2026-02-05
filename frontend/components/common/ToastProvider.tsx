import React, { createContext, useCallback, useContext, useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, Animated, Easing, Platform } from 'react-native';

type ToastKind = 'info' | 'success' | 'error' | 'warning';
interface ToastItem { id:string; message:string; kind:ToastKind; duration:number; created:number }

interface ToastContextShape { show: (message:string, opts?: { kind?:ToastKind; duration?:number }) => void }

const ToastContext = createContext<ToastContextShape>({ show: ()=>{} });

export const useToast = () => useContext(ToastContext);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const anims = useRef<Record<string, Animated.Value>>({});

  // Purge stale toasts safety
  useEffect(()=> {
    const iv = setInterval(()=> {
      setToasts(list => list.filter(t => Date.now() - t.created < t.duration + 800));
    }, 1200);
    return ()=> clearInterval(iv);
  }, []);

  const show = useCallback((message:string, opts?:{ kind?:ToastKind; duration?:number }) => {
    const id = Math.random().toString(36).slice(2);
    const toast:ToastItem = { id, message, kind: opts?.kind || 'info', duration: opts?.duration || 3000, created: Date.now() };
    anims.current[id] = new Animated.Value(0);
    setToasts(prev => [...prev, toast]);
    // animate in
    requestAnimationFrame(()=> {
      Animated.timing(anims.current[id], { toValue:1, duration:260, easing:Easing.out(Easing.cubic), useNativeDriver:true }).start();
    });
    // schedule out
    setTimeout(()=> {
      Animated.timing(anims.current[id], { toValue:0, duration:220, easing:Easing.in(Easing.cubic), useNativeDriver:true }).start(({ finished })=> {
        if(finished){ setToasts(prev => prev.filter(t=> t.id!==id)); delete anims.current[id]; }
      });
    }, toast.duration);
  }, []);

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <View pointerEvents="none" style={styles.wrapper}>
        {toasts.map((t, idx)=> {
          const anim = anims.current[t.id] || new Animated.Value(1);
          const translateY = anim.interpolate({ inputRange:[0,1], outputRange:[20,0] });
          const opacity = anim;
          const kindStyle = (t.kind==='success'? styles.toast_success : t.kind==='error'? styles.toast_error : t.kind==='warning'? styles.toast_warning : styles.toast_info);
          return (
            <Animated.View key={t.id} style={[styles.toast, kindStyle, { opacity, transform:[{ translateY }], marginTop: idx===0?0:8 }]}> 
              <Text style={styles.text} numberOfLines={3}>{t.message}</Text>
            </Animated.View>
          );
        })}
      </View>
    </ToastContext.Provider>
  );
};

const styles = StyleSheet.create({
  wrapper:{ position:'absolute', left:0, right:0, bottom: Platform.select({ ios:70, default:40 }), alignItems:'center', paddingHorizontal:16, zIndex:99999, elevation:99999 },
  toast:{ minWidth:180, maxWidth:'90%', borderRadius:14, paddingVertical:10, paddingHorizontal:14, shadowColor:'#000', shadowOpacity:0.25, shadowRadius:8, elevation:99999, zIndex:99999 },
  text:{ color:'#fff', fontSize:13, fontWeight:'600' },
  toast_info:{ backgroundColor:'#1976d2' },
  toast_success:{ backgroundColor:'#2e7d32' },
  toast_error:{ backgroundColor:'#c62828' },
  toast_warning:{ backgroundColor:'#ed6c02' }
});

export default ToastProvider;
