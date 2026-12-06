import { contractError, fieldsList } from './contract.js';
import type { Fields } from './contract.js';
import type { JellyfinHttp } from './http.js';

// Jellyfin's scheduled tasks (#13). GGTV starts the Refresh Guide task after its guide changes, so the Live TV guide
// shows the new programmes without waiting for Jellyfin's own schedule.

/** The Refresh Guide task's key. Its id differs from server to server, so it is found by this key. */
export const REFRESH_GUIDE_TASK_KEY = 'RefreshGuide';

export interface TaskResult {
  /** Completed, Failed, Cancelled or Aborted. */
  status: string;
  endTimeUtc: string | null;
}

export interface ScheduledTask {
  id: string;
  key: string;
  name: string;
  /** Idle, Cancelling or Running. */
  state: string;
  /** While it runs, 0 to 100; otherwise null. */
  currentProgressPercentage: number | null;
  /** How its last run ended; null if it never ran. */
  lastResult: TaskResult | null;
}

function parseTask(f: Fields): ScheduledTask {
  const last = f.optObj('LastExecutionResult');
  return {
    id: f.str('Id'),
    key: f.str('Key'),
    name: f.str('Name'),
    state: f.str('State'),
    currentProgressPercentage: f.optNum('CurrentProgressPercentage'),
    lastResult: last === null ? null : { status: last.str('Status'), endTimeUtc: last.optStr('EndTimeUtc') },
  };
}

/** Every scheduled task (GET /ScheduledTasks). */
export async function getScheduledTasks(http: JellyfinHttp): Promise<ScheduledTask[]> {
  return fieldsList(await http.getJson('/ScheduledTasks'), 'GET /ScheduledTasks').map(parseTask);
}

/** Starts a task now (POST /ScheduledTasks/Running/{taskId}). */
export async function startScheduledTask(http: JellyfinHttp, taskId: string): Promise<void> {
  await http.send('POST', `/ScheduledTasks/Running/${encodeURIComponent(taskId)}`);
}

/** Starts the Refresh Guide task and answers its id. A server without that task is a contract error. */
export async function refreshGuide(http: JellyfinHttp): Promise<string> {
  const task = (await getScheduledTasks(http)).find((entry) => entry.key === REFRESH_GUIDE_TASK_KEY);
  if (task === undefined) {
    throw contractError('GET /ScheduledTasks', 'response', `has no task with the key ${REFRESH_GUIDE_TASK_KEY}`);
  }
  await startScheduledTask(http, task.id);
  return task.id;
}
