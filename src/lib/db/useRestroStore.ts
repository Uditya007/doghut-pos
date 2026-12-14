'use client';

import { useSyncExternalStore } from 'react';
import { restroStore, AppState } from './store';

export function useRestroStore(): AppState {
  return useSyncExternalStore(
    (callback) => restroStore.subscribe(callback),
    () => restroStore.getState(),
    () => restroStore.getState() // server snapshot
  );
}
