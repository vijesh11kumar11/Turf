import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import SearchHeader from './SearchHeader';
import { RootStackParamList } from '../types/navigation';


type NavigationProp = NativeStackNavigationProp<RootStackParamList>;


const HeaderWithIcons: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();


  const handleNotificationPress = () => {
    navigation.navigate('Notifications');
  };


  const handleChatPress = () => {
    navigation.navigate('ChatList');
  };


  return (
    <View style={styles.headerContainer}>
      <SearchHeader style={styles.searchHeader} />
      <TouchableOpacity
        style={styles.iconButton}
        onPress={handleChatPress}
      >
        <Text style={styles.icon}>💬</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.iconButton}
        onPress={handleNotificationPress}
      >
        <Text style={styles.icon}>🔔</Text>
      </TouchableOpacity>
    </View>
  );
};


const styles = StyleSheet.create({
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 10,
  },
  searchHeader: {
    width: 140,
    marginRight: 10,
  },
  iconButton: {
    padding: 8,
    marginLeft: 4,
  },
  icon: {
    fontSize: 20,
  },
});


export default HeaderWithIcons;




