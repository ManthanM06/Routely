import { createContext, useContext, useState, type ReactNode } from 'react';
import { key } from './api/cache';
import { usePlan, useStations } from './api/hooks';
import type { Search, Journey } from './api/cache';
import type { Place } from './api/client';

export function serviceTime(hour: number, minute: number) {
  return (hour === 0 && minute <= 30 ? 86400 : 0) + hour * 3600 + minute * 60;
}
export function clock(seconds: number) {
  return new Date(seconds * 1000).toISOString().slice(11, 16);
}
function initial() {
  const now = new Date(Date.now() + 330 * 60000);
  return {
    departureTime: serviceTime(now.getUTCHours(), now.getUTCMinutes()),
    persona: 'daily_commuter' as const,
    depth: 0 as const,
    sundayBlock: false,
  };
}
type Draft = Omit<Search, 'origin' | 'destination'> & { origin?: Place; destination?: Place };
function useModel() {
  const [draft, setDraft] = useState<Draft>(initial);
  const [saved, setSaved] = useState<Journey>();
  const [selected, select] = useState(0);
  const [snap, setSnap] = useState(1);
  const { origin, destination } = draft;
  const search = origin && destination ? { ...draft, origin, destination } : undefined;
  const query = usePlan(saved ? undefined : search);
  const stations = useStations();
  const journey = saved ?? query.data;
  function update(change: Partial<Draft>) {
    setSaved(undefined);
    setDraft((old) => ({ ...old, ...change }));
    select(0);
    setSnap(1);
  }
  function open(j: Journey, replan = false) {
    if (replan && !saved && search && key(search) === key(j.search)) void query.refetch();
    update({ ...j.search, monthlyPass: j.search.monthlyPass });
    if (!replan) {
      setSaved(j);
      select(j.selected ?? 0);
    }
  }
  return {
    draft,
    update,
    open,
    selected,
    select,
    journey,
    query,
    stations: stations.data,
    snap,
    setSnap,
    snapshot: !!saved,
    active: journey?.result.itineraries[selected] ?? journey?.result.itineraries[0],
  };
}
const Context = createContext<ReturnType<typeof useModel> | null>(null);
export function JourneyProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useModel()}>{children}</Context.Provider>;
}
export function useJourney() {
  const value = useContext(Context);
  if (!value) throw Error('JourneyProvider missing');
  return value;
}
