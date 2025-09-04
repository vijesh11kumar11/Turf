import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

interface Props {
  weekUtilizationPct: number; // 0-100
  revenueGoal?: number;
  revenueActual?: number;
}

const StadiumDashboard: React.FC<Props> = ({ weekUtilizationPct, revenueGoal, revenueActual }) => {
  const pct = Math.min(100, Math.max(0, weekUtilizationPct));
  const revGoal = revenueGoal||0;
  const revActual = revenueActual||0;
  const revPct = revGoal>0? Math.min(100, Math.round((revActual/revGoal)*100)) : 0;
  return (
    <View style={styles.container}>
      <View style={styles.card}> 
        <Text style={styles.cardTitle}>Utilization</Text>
        <View style={styles.barBg}>
          <LinearGradient colors={['#2ecc71','#f1c40f','#e74c3c']} start={[0,0]} end={[1,0]} style={[styles.barFill,{ transform:[{ scaleX: pct/100 }] }]} />
        </View>
        <Text style={styles.metricText}>{pct}% of playable hours booked</Text>
      </View>
      <View style={styles.card}> 
        <Text style={styles.cardTitle}>Revenue</Text>
        <View style={styles.barBg}>
          <LinearGradient colors={['#4facfe','#00f2fe']} start={[0,0]} end={[1,0]} style={[styles.barFill,{ transform:[{ scaleX: revPct/100 }] }]} />
        </View>
        <Text style={styles.metricText}>₹{revActual} / {revGoal? '₹'+revGoal : '—'} ({revPct}%)</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container:{ flexDirection:'row', gap:12, flexWrap:'wrap', justifyContent:'space-between', marginTop:16 },
  card:{ flexGrow:1, flexBasis:'48%', backgroundColor:'#102033', padding:12, borderRadius:14, borderWidth:1, borderColor:'#1e3d60' },
  cardTitle:{ color:'#fff', fontWeight:'700', fontSize:13, marginBottom:6, letterSpacing:0.5 },
  barBg:{ height:10, backgroundColor:'#0a1a29', borderRadius:6, overflow:'hidden', marginBottom:6 },
  barFill:{ height:'100%', width:'100%', transform:[{ scaleX: 0 }], transformOrigin:'left' as any },
  metricText:{ color:'#d0e4ff', fontSize:11, fontWeight:'600' }
});

export default StadiumDashboard;
