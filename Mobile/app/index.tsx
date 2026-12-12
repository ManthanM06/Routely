import { Text,View } from 'react-native';
import { type,useColors } from '../src/theme/tokens';
export default function Explore(){
  const c=useColors();
  return <View style={{flex:1,justifyContent:'center',backgroundColor:c.paper}}>
    <Text style={[type.title,{color:c.ink}]}>TranzMetMMR</Text>
  </View>;
}
