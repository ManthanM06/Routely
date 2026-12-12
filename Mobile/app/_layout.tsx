import {Stack} from 'expo-router';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {JourneyProvider} from '../src/Journey';
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
export default function Layout(){
  return <GestureHandlerRootView style={{flex:1}}><QueryClientProvider client={client}>
    <JourneyProvider><Stack screenOptions={{headerShown:false}}/></JourneyProvider>
  </QueryClientProvider></GestureHandlerRootView>;
}
