import {Stack} from 'expo-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
export default function Layout(){
  return <QueryClientProvider client={client}><Stack screenOptions={{headerShown:false}}/></QueryClientProvider>;
}
