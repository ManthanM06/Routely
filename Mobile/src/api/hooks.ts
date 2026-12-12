import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNetInfo } from '@react-native-community/netinfo';
import { api, suggest, type Match } from './client';
import {
  empty,
  hydrate,
  key,
  loadStations,
  remember,
  write,
  type History,
  type Journey,
  type Search,
} from './cache';
import type { DelayRequest, PlanRequest } from '../types/v2';

export function useNetworkStatus() {
  return useNetInfo().isConnected !== false;
}
export function useHistory() {
  const qc = useQueryClient();
  const history = useQuery({
    queryKey: ['history'],
    queryFn: hydrate,
    staleTime: Infinity,
    networkMode: 'always',
  });
  function add(j: Journey, save = false) {
    const next = remember(qc.getQueryData<History>(['history']) ?? empty, j, save);
    qc.setQueryData(['history'], next);
    void write('history', next).catch(() => qc.setQueryData(['storageError'], true));
  }
  const warning = useQuery<boolean>({
    queryKey: ['storageError'],
    queryFn: async () => false,
    enabled: false,
  });
  return { history: history.data ?? empty, ready: history.isSuccess, add, warning: warning.data };
}
export function useStations() {
  const online = useNetworkStatus();
  return useQuery({
    queryKey: ['stations', online],
    staleTime: 3600000,
    networkMode: 'always',
    queryFn: async () => {
      if (online)
        try {
          const data = await api.stations();
          void write('stations', data).catch(() => {});
          return data;
        } catch {
          /* retain station lookup during outages */
        }
      return (await loadStations()) ?? {};
    },
  });
}
export function useSearch(input: string) {
  const online = useNetworkStatus();
  const { data: stations } = useStations();
  const [term, setTerm] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setTerm(input.trim()), 350);
    return () => clearTimeout(id);
  }, [input]);
  const query = useQuery({
    queryKey: ['places', term],
    enabled: online && term.length >= 3,
    queryFn: () => suggest(term),
    retry: false,
  });
  const local: Match[] = input.trim()
    ? Object.values(stations ?? {})
        .filter((s) => s.name.toLowerCase().startsWith(input.trim().toLowerCase()))
        .slice(0, 5)
    : [];
  return [...local, ...(online && input.trim() === term ? (query.data ?? []) : [])];
}
export function toRequest(s: Search): PlanRequest {
  const { origin, destination, departureTime, depth, sundayBlock, persona, monthlyPass } = s;
  return {
    origin: { lat: origin.lat, lng: origin.lng },
    destination: { lat: destination.lat, lng: destination.lng },
    departureTime,
    persona,
    monthlyPass,
    monsoon: depth === 160,
    sundayBlock,
  };
}
export function usePlan(search?: Search) {
  const online = useNetworkStatus();
  const { history, ready, add } = useHistory();
  const id = search && key(search);
  const cached = [...history.recent, ...history.saved].find((j) => key(j.search) === id);
  const query = useQuery({
    queryKey: ['plan', id],
    enabled: !!search && online && ready,
    retry: false,
    networkMode: 'always',
    queryFn: async () => {
      if (!search) throw Error('Choose two locations.');
      if (search.depth === 80) {
        const { events } = await api.disruptions(true);
        if (
          !events.some(
            (e) =>
              e.type === 'flood' &&
              e.depthMm === 80 &&
              e.line === 'Central' &&
              e.stops.includes('SIN') &&
              e.stops.includes('CLA'),
          )
        )
          throw Error('80 mm simulation is unavailable.');
      }
      const result = await api.plan(toRequest(search), search.depth === 80);
      const j = { search, result, at: Date.now() };
      add(j);
      return j;
    },
  });
  return { ...query, data: query.data ?? cached };
}
export const useFare = () => useMutation({ mutationFn: api.fare });
export function useDisruptions(mild = false) {
  const online = useNetworkStatus();
  return useQuery({
    queryKey: ['disruptions', mild],
    queryFn: () => api.disruptions(mild),
    enabled: online,
    retry: false,
  });
}
export function useDelay(mild = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (q: DelayRequest) => api.delay(q, mild),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plan'] }),
  });
}
