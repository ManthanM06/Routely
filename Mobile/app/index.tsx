import {View} from 'react-native';
import {useState} from 'react';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useJourney} from '../src/Journey';
import MapCanvas from '../src/components/MapCanvas';
import Sheet,{heights} from '../src/components/Sheet';
import SearchCard from '../src/components/SearchCard';
import {Routes} from '../src/components/Routes';
import {Button,Label} from '../src/components/Controls';
import {useHistory,useNetworkStatus} from '../src/api/hooks';
import {useColors} from '../src/theme/tokens';

export default function Explore(){
  const {draft,query,journey,snap,setSnap,active,stations,snapshot}=useJourney();
  const online=useNetworkStatus(),{warning}=useHistory(),c=useColors();
  const [height,setHeight]=useState(700);
  const [top,setTop]=useState(200);
  const status=warning?'Storage unavailable':!online?'Offline':snapshot?'Saved copy':query.isError&&journey?'Last known route':'';
  return <SafeAreaView edges={['top']} style={{flex:1,backgroundColor:c.ground}}>
    <View style={{flex:1}} onLayout={e=>setHeight(e.nativeEvent.layout.height)}>
      <MapCanvas origin={draft.origin} destination={draft.destination} itinerary={active} stations={stations}
        top={Math.min(height*.34,top+16)} bottom={active?Math.min(height*.48,heights(height)[snap]):32}/>
      <View style={{padding:12,gap:6}} onLayout={e=>setTop(e.nativeEvent.layout.height)}>
        <SearchCard/>
        {!!status&&<Label kind="small" style={{backgroundColor:c.paper,color:c.alert,padding:8,borderRadius:12,alignSelf:'flex-start'}}>{status}</Label>}
        {query.isFetching&&<Label style={{backgroundColor:c.paper,padding:8}}>Finding routes…</Label>}
        {draft.origin&&draft.destination&&!active&&!query.isFetching&&<View style={{backgroundColor:c.paper,padding:12,gap:6}}>
          <Label>{!online?'No cached journey for these settings':query.isError?'Planner unavailable. Check your connection.':'No route found for these places.'}</Label>
          {online&&<Button label="Retry" onPress={()=>void query.refetch()}/>}
        </View>}
      </View>
      {active&&<Sheet height={height} snap={snap} setSnap={setSnap}><Routes/></Sheet>}
    </View>
  </SafeAreaView>;
}
