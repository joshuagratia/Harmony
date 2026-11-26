import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { DEFAULT_SETTINGS, seedState } from './lib/seed';
import { animateLayout } from './ui/motion';
import { loadBirthdays } from './lib/contacts';
import { deviceRange, exportToDevice, loadDeviceEvents } from './lib/device';
import { rescheduleAll } from './lib/notifications';
import type { DevEv, State } from './lib/types';

const KEY = 'agenda-v1';

interface Toast {
  id: number;
  text: string;
  undo: boolean;
}

interface Ctx {
  st: State;
  ready: boolean;
  dev: DevEv[];
  unlocked: boolean;
  /** Modifie l'état ; `label` affiche un message avec « Annuler ». */
  update: (fn: (draft: State) => void, label?: string, undoable?: boolean) => void;
  undo: () => void;
  toast: Toast | null;
  say: (text: string) => void;
  hideToast: () => void;
  refreshDevice: () => Promise<void>;
  refreshBirthdays: () => Promise<void>;
  authenticate: (reason: string) => Promise<boolean>;
  lock: () => void;
}

const AgendaCtx = createContext<Ctx | null>(null);
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function migrate(x: any): State {
  const base = seedState();
  if (!x || x.v !== 1 || !Array.isArray(x.events)) return base;
  return {
    v: 1,
    events: x.events,
    tasks: Array.isArray(x.tasks) ? x.tasks : [],
    notes: Array.isArray(x.notes) ? x.notes : [],
    cals: Array.isArray(x.cals) && x.cals.length ? x.cals : base.cals,
    lists: Array.isArray(x.lists) && x.lists.length ? x.lists : base.lists,
    folders: Array.isArray(x.folders) && x.folders.length ? x.folders : base.folders,
    evDone: x.evDone || {},
    bills: Array.isArray(x.bills) ? x.bills : base.bills,
    bdays: Array.isArray(x.bdays) ? x.bdays : [],
    set: { ...DEFAULT_SETTINGS, ...(x.set || {}) },
    devMap: x.devMap || {},
  };
}

export function AgendaProvider({ children }: { children: React.ReactNode }) {
  const [st, setSt] = useState<State>(() => seedState());
  const [ready, setReady] = useState(false);
  const [dev, setDev] = useState<DevEv[]>([]);
  const [unlocked, setUnlocked] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const last = useRef<State | null>(null);
  const cur = useRef(st);
  cur.current = st;
  const timers = useRef<{ save?: ReturnType<typeof setTimeout>; notif?: ReturnType<typeof setTimeout>; exp?: ReturnType<typeof setTimeout> }>({});

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) setSt(migrate(JSON.parse(raw)));
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const refreshDevice = useCallback(async () => {
    try {
      const { from, to } = deviceRange(new Date());
      setDev(await loadDeviceEvents(cur.current, from, to));
    } catch {
      setDev([]);
    }
  }, []);

  // Enregistrement, rappels et recopie vers le calendrier du téléphone après chaque modification.
  useEffect(() => {
    if (!ready) return;
    const t = timers.current;
    clearTimeout(t.save);
    t.save = setTimeout(() => AsyncStorage.setItem(KEY, JSON.stringify(st)).catch(() => {}), 250);
    clearTimeout(t.notif);
    t.notif = setTimeout(() => rescheduleAll(st), 1200);
    clearTimeout(t.exp);
    if (st.set.exportCal) {
      t.exp = setTimeout(async () => {
        const map = await exportToDevice(st).catch(() => st.devMap);
        if (JSON.stringify(map) !== JSON.stringify(cur.current.devMap)) setSt((s) => ({ ...s, devMap: map }));
      }, 3000);
    }
  }, [st, ready]);

  useEffect(() => {
    if (ready) refreshDevice();
  }, [ready, st.set.deviceCals.join(','), refreshDevice]);

  // Anniversaires relus dans les contacts à l'ouverture et au retour dans l'application.
  const refreshBirthdays = useCallback(async () => {
    const list = await loadBirthdays();
    if (list && JSON.stringify(list) !== JSON.stringify(cur.current.bdays)) setSt((s) => ({ ...s, bdays: list }));
  }, []);
  useEffect(() => {
    if (ready && st.set.bdays) refreshBirthdays();
  }, [ready, st.set.bdays, refreshBirthdays]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        refreshDevice();
        if (cur.current.set.bdays) refreshBirthdays();
        rescheduleAll(cur.current);
      }
      if (s === 'background') setUnlocked(false);
    });
    return () => sub.remove();
  }, [refreshDevice, refreshBirthdays]);

  const say = useCallback((text: string) => setToast({ id: Date.now(), text, undo: false }), []);

  const update = useCallback((fn: (d: State) => void, label?: string, undoable = true) => {
    animateLayout();
    setSt((prev) => {
      if (undoable) last.current = prev;
      const d = clone(prev);
      fn(d);
      return d;
    });
    if (label) setToast({ id: Date.now(), text: label, undo: undoable });
  }, []);

  const undo = useCallback(() => {
    animateLayout();
    if (last.current) {
      const p = last.current;
      last.current = null;
      setSt(p);
    }
    setToast(null);
  }, []);

  const authenticate = useCallback(async (reason: string) => {
    try {
      const has = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
      if (!has) {
        // Sans empreinte ni visage enregistrés, le code du téléphone fait foi.
        const r = await LocalAuthentication.authenticateAsync({ promptMessage: reason, disableDeviceFallback: false });
        if (r.success) setUnlocked(true);
        return r.success;
      }
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: 'Annuler', disableDeviceFallback: false });
      if (r.success) setUnlocked(true);
      return r.success;
    } catch {
      return false;
    }
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      st, ready, dev, unlocked, update, undo, toast, say,
      hideToast: () => setToast(null),
      refreshDevice, refreshBirthdays, authenticate,
      lock: () => setUnlocked(false),
    }),
    [st, ready, dev, unlocked, update, undo, toast, say, refreshDevice, refreshBirthdays, authenticate],
  );
  return <AgendaCtx.Provider value={value}>{children}</AgendaCtx.Provider>;
}

export function useAgenda() {
  const c = useContext(AgendaCtx);
  if (!c) throw new Error('useAgenda hors de AgendaProvider');
  return c;
}
