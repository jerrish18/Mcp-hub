import { useShallow } from 'zustand/react/shallow';
import { useHubStore, type HubState } from './useHubStore';

export function useHubFields<K extends keyof HubState>(keys: readonly K[]): Pick<HubState, K> {
  return useHubStore(useShallow(state => {
    const selection = {} as Pick<HubState, K>;
    for (const key of keys) selection[key] = state[key];
    return selection;
  }));
}
