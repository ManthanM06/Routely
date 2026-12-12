import {fireEvent,render,screen,waitFor} from '@testing-library/react-native';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Explore from '../app';
import {JourneyProvider,serviceTime} from '../src/Journey';
import fixture from './fixtures/college.json';
import {api} from '../src/api/client';
import Storage from '@react-native-async-storage/async-storage';

jest.mock('../src/components/MapCanvas',()=>({__esModule:true,default:({itinerary}: {itinerary?:{monetaryFare:number}})=>{
  const {Text}=jest.requireActual('react-native');
  return <Text>Map fare {itinerary?.monetaryFare??'none'}</Text>;
}}));
jest.mock('@react-native-community/datetimepicker',()=>()=>null);
jest.mock('expo-location',()=>({requestForegroundPermissionsAsync:async()=>({granted:false})}));
jest.mock('react-native-gesture-handler',()=>({GestureDetector:({children}:{children:React.ReactNode})=>children,usePanGesture:()=>null}));
jest.mock('react-native-worklets',()=>({scheduleOnRN:jest.fn()}));
jest.mock('react-native-reanimated',()=>({__esModule:true,default:{View:jest.requireActual('react-native').View},
 useSharedValue:(initial:number)=>({get:()=>initial,set:jest.fn()}),useAnimatedStyle:()=>({}),withTiming:jest.fn()}));
const press=async(name:string)=>fireEvent.press(await screen.findByRole('button',{name}));
const client=()=>new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});
afterEach(()=>{jest.restoreAllMocks();});
test('autocomplete, persona, card and map selection',async()=>{
  await Storage.clear();
  jest.spyOn(api,'stations').mockResolvedValue({
    DI:{name:'Dombivli',coordinates:{lat:19.218,lng:73.086}},
    GNSL:{name:'Ghansoli',coordinates:{lat:19.116,lng:73.007}}
  });
  const fetcher=jest.spyOn(global,'fetch').mockResolvedValue({ok:true,json:async()=>fixture} as Response);
  await render(<QueryClientProvider client={client()}><JourneyProvider><Explore/></JourneyProvider></QueryClientProvider>);
  await press('Use GPS');
  expect(screen.getByText(/Location is off/)).toBeTruthy();
  for(const [input,name] of [['Starting place','Dombivli'],['Destination','Ghansoli']]){
    await fireEvent.changeText(screen.getByLabelText(input),name.slice(0,2));
    await press(name);
  }
  await screen.findByText('Map fare 45');
  await press('Student');
  await waitFor(()=>expect(fetcher).toHaveBeenCalledWith(expect.stringMatching(/api\/v2\/plan$/),expect.objectContaining({body:expect.stringContaining('student_budget')})));
  await press('Route 2 for ₹10');
  expect(screen.getByText('Map fare 10')).toBeTruthy();
  expect(screen.queryByText(/undefined|NaN/)).toBeNull();
});
test('midnight service day ends at 00:30',()=>{
  expect(serviceTime(0,30)).toBe(88200);
  expect(serviceTime(1,0)).toBe(3600);
});
