// import React, { useEffect, useState } from 'react';
// import { StatusBar } from 'expo-status-bar';
// import { StyleSheet, Text, View } from 'react-native';
// import axios from 'axios';

// export default function App(): React.JSX.Element {
//   const [status, setStatus] = useState<string>('Checking...');

//   useEffect(() => {
//     axios.get('http://localhost:5000/health')
//       .then(response => {
//         setStatus(response.data.status);
//         console.log('Health Check:', response.data);
//       })
//       .catch(error => {
//         setStatus('Failed to connect');
//         console.error('API Error:', error.message);
//       });
//   }, []);

//   return (
//     <View style={styles.container}>
//       <Text style={styles.title}>⚽ Football Turf Booking App</Text>
//       <Text>Server Status: {status}</Text>
//       <StatusBar style="auto" />
//     </View>
//   );
// }

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: '#fff',
//     alignItems: 'center',
//     justifyContent: 'center',
//   },
//   title: {
//     fontSize: 18,
//     fontWeight: 'bold',
//     marginBottom: 10,
//   }
// });
"use client"
import { StatusBar } from "expo-status-bar"
import AppNavigator from "./navigation/index"

export default function App() {
  return (
    <>
      <StatusBar style="auto" />
      <AppNavigator />
    </>
  )
}

