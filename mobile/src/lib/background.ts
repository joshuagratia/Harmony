import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { rescheduleAll } from './notifications';
import { DEFAULT_SETTINGS } from './seed';
import type { State } from './types';

/**
 * Tâche de fond : le téléphone réveille Harmony de temps en temps (toutes les 6 h environ),
 * même si personne ne l'ouvre, pour reprogrammer les rappels des 30 jours suivants.
 * Les rappels déjà programmés, eux, sont déclenchés par le système : ils arrivent application fermée,
 * écran verrouillé, sans connexion, et sont reprogrammés après un redémarrage du téléphone.
 */
export const REMINDER_TASK = 'harmonie-rappels';

if (Platform.OS !== 'web') {
  try {
    TaskManager.defineTask(REMINDER_TASK, async () => {
      try {
        const raw = await AsyncStorage.getItem('agenda-v1');
        if (raw) {
          const st = JSON.parse(raw) as State;
          st.set = { ...DEFAULT_SETTINGS, ...(st.set || {}) };
          st.tasks = st.tasks || [];
          st.bills = st.bills || [];
          st.cals = st.cals || [];
          await rescheduleAll(st);
        }
        return BackgroundTask.BackgroundTaskResult.Success;
      } catch {
        return BackgroundTask.BackgroundTaskResult.Failed;
      }
    });
  } catch {
    // Tâche déjà définie.
  }
}

export async function registerReminderTask() {
  if (Platform.OS === 'web') return;
  try {
    if (!(await TaskManager.isTaskRegisteredAsync(REMINDER_TASK))) await BackgroundTask.registerTaskAsync(REMINDER_TASK, { minimumInterval: 360 });
  } catch {
    // Tâches de fond indisponibles (par exemple désactivées par l'utilisateur) : les rappels déjà programmés restent valables.
  }
}
