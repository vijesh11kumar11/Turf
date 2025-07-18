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
  await AsyncStorage.clear();
};
