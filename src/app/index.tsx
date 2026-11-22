import { View } from 'react-native';
import { colors } from '@/theme';

// The gate in the root layout decides where to go; this is only what shows for the instant before it does.
export default function Index() {
  return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
}
