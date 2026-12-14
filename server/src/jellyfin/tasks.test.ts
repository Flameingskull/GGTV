import { describe, expect, it } from 'vitest';
import { getScheduledTasks, refreshGuide, startScheduledTask } from './tasks.js';
import { fakeClient } from './testing/fake-fetch.js';
import { fixtureJson, withoutField } from './testing/fixtures.js';

// Contract tests for the scheduled tasks, against an answer recorded from Jellyfin 12.4.0 (#13). Each "fails when"
// test deletes one field the code relies on and expects a contract error naming it.

const BASE = 'http://jellyfin.test:8096';
const GUIDE_TASK = '60000000000000000000000000000002';

describe('getScheduledTasks', () => {
  it('reads every task with its state and how its last run ended', async () => {
    const client = fakeClient(() => ({ json: fixtureJson('scheduled-tasks.json') }));
    const tasks = await getScheduledTasks(client.http);
    expect(client.calls[0].url).toBe(`${BASE}/ScheduledTasks`);
    expect(tasks.map((task) => task.key)).toEqual(['RefreshLibrary', 'RefreshGuide', 'CleanLogFiles']);
    expect(tasks[0]).toEqual({
      id: '60000000000000000000000000000001',
      key: 'RefreshLibrary',
      name: 'Refresh Library',
      state: 'Running',
      currentProgressPercentage: 42.5,
      lastResult: { status: 'Completed', endTimeUtc: '2026-11-27T03:04:10.0000000Z' },
    });
    expect(tasks[1]).toMatchObject({
      state: 'Idle',
      currentProgressPercentage: null,
      lastResult: { status: 'Failed' },
    });
    expect(tasks[2].lastResult).toBeNull();
  });

  it.each(['1.Id', '1.Key', '1.Name', '1.State', '1.LastExecutionResult.Status'])(
    'fails when %s is missing',
    async (path) => {
      const client = fakeClient(() => ({ json: withoutField(fixtureJson('scheduled-tasks.json'), path) }));
      const where = path.replace(/^1/, 'response[1]');
      await expect(getScheduledTasks(client.http)).rejects.toMatchObject({
        kind: 'contract',
        message: `GET /ScheduledTasks: ${where} is missing`,
      });
    },
  );
});

describe('startScheduledTask', () => {
  it('starts the task now, sent once', async () => {
    const client = fakeClient(() => ({ status: 204 }));
    await startScheduledTask(client.http, GUIDE_TASK);
    expect(client.calls).toHaveLength(1);
    expect(client.calls[0].method).toBe('POST');
    expect(client.calls[0].url).toBe(`${BASE}/ScheduledTasks/Running/${GUIDE_TASK}`);
  });
});

describe('refreshGuide', () => {
  it('finds the Refresh Guide task by its key and starts it', async () => {
    const client = fakeClient((call) =>
      call.method === 'GET' ? { json: fixtureJson('scheduled-tasks.json') } : { status: 204 },
    );
    await expect(refreshGuide(client.http)).resolves.toBe(GUIDE_TASK);
    expect(client.calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `GET ${BASE}/ScheduledTasks`,
      `POST ${BASE}/ScheduledTasks/Running/${GUIDE_TASK}`,
    ]);
  });

  it('fails as a contract error, starting nothing, when the server has no such task', async () => {
    const tasks = (fixtureJson('scheduled-tasks.json') as { Key: string }[]).filter(
      (task) => task.Key !== 'RefreshGuide',
    );
    const client = fakeClient(() => ({ json: tasks }));
    await expect(refreshGuide(client.http)).rejects.toMatchObject({
      kind: 'contract',
      message: 'GET /ScheduledTasks: response has no task with the key RefreshGuide',
    });
    expect(client.calls).toHaveLength(1);
  });
});
