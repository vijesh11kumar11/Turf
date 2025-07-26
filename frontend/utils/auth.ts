import AsyncStorage from '@react-native-async-storage/async-storage';

export const checkLogin = async () => {
  const token = await AsyncStorage.getItem('authToken');
  const phone = await AsyncStorage.getItem('userPhone');
  const role = await AsyncStorage.getItem('userRole');

  if (token && phone && role) {
    return { token, phone, role };
  }
  return null;
};

export const logout = async () => {
  // Clear only authentication-related data, keep profile data for potential re-login
  await AsyncStorage.removeItem('authToken');
  await AsyncStorage.removeItem('userPhone');
  await AsyncStorage.removeItem('userRole');
  await AsyncStorage.removeItem('username');
  await AsyncStorage.removeItem('currentScreen');
  
  // Optional: If you want to clear profile data too, uncomment these:
  // await AsyncStorage.removeItem('bio');
  // await AsyncStorage.removeItem('profilePhoto');
};
