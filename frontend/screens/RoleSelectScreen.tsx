import React from 'react';
import { View, Button, StyleSheet, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'RoleSelect'>;

const RoleSelectScreen = () => {
  const navigation = useNavigation<NavigationProp>();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Who are you?</Text>
      <Button title="Normal User" onPress={() => navigation.navigate('Login', { role: 'user' })} />
      <View style={{ height: 20 }} />
      <Button title="Turf Owner" onPress={() => navigation.navigate('Login', { role: 'owner' })} />
    </View>
  );
};

export default RoleSelectScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 30,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 30,
  },
});
