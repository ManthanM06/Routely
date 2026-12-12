import Storage from '@react-native-async-storage/async-storage';
import {z} from 'zod';
import {base,place,response,stationsSchema} from './client';

export const searchSchema=z.object({origin:place,destination:place,departureTime:z.number(),
  persona:z.enum(['daily_commuter','student_budget','elderly_mobility']),
  depth:z.union([z.literal(0),z.literal(80),z.literal(160)]),sundayBlock:z.boolean(),monthlyPass:z.number().optional()});
export type Search=z.infer<typeof searchSchema>;
const journey=z.object({selected:z.number().optional(),search:searchSchema,result:response,at:z.number()});
export type Journey=z.infer<typeof journey>;
const history=z.object({recent:z.array(journey),saved:z.array(journey)});
export type History=z.infer<typeof history>;
export const empty:History={recent:[],saved:[]};
export const key=(s:Search)=>JSON.stringify(searchSchema.parse(s));
const prefix='tranzmet:v2:'+base+':';
async function read<T>(name:string,schema:z.ZodType<T>){
  try {return schema.safeParse(JSON.parse(await Storage.getItem(prefix+name)??'null')).data;}
  catch{return undefined;}
}
let pending=Promise.resolve();
export function write(name:string,value:unknown){
  pending=pending.catch(()=>{}).then(()=>Storage.setItem(prefix+name,JSON.stringify(value)));
  return pending;
}
export const hydrate=async()=>await read('history',history)??empty;
export const loadStations=()=>read('stations',stationsSchema);
export function remember(h:History,j:Journey,save=false):History{
  const group=save?'saved':'recent';
  const rest=h[group].filter(x=>key(x.search)!==key(j.search));
  const remove=save && rest.length!==h.saved.length;
  return {...h,[group]:remove?rest:[j,...rest].slice(0,save?30:8)};
}
