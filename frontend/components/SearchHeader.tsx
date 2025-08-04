import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import SearchDropdown from './SearchDropdown';
import { RootStackParamList } from '../types/navigation';


type NavigationProp = NativeStackNavigationProp<RootStackParamList>;


interface SearchHeaderProps {
  style?: any;
}


const SearchHeader: React.FC<SearchHeaderProps> = ({ style }) => {
  const navigation = useNavigation<NavigationProp>();


  const handleOwnerSelection = (owner: any) => {
    console.log('Selected owner:', owner);
    // Navigate to the owner's profile
    navigation.navigate('TurfProfileView', { ownerId: owner.id });
  };


  return (
    <SearchDropdown
      onSelectOwner={handleOwnerSelection}
      style={style}
    />
  );
};


export default SearchHeader;