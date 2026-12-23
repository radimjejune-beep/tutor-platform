import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { journalStart } from '../src/journal-calendar.js';

test('new lesson always uses the selected local journal day, including near midnight', () => {
  const now = new Date(2026, 11, 9, 19, 7);
  assert.equal(journalStart('2026-12-11', now).getTime(), new Date(2026, 11, 11, 18, 0).getTime());
  assert.equal(journalStart('2026-12-06', now).getTime(), new Date(2026, 11, 6, 18, 0).getTime());
  assert.equal(journalStart('2026-12-09', now).getTime(), new Date(2026, 11, 9, 19, 15).getTime());
  assert.equal(journalStart('2026-12-09', new Date(2026, 11, 9, 23, 56)).getDate(), 9);
});

async function sessionClient(storage) {
  const src = await readFile(new URL('../src/api.js', import.meta.url), 'utf8');
  const sandbox = vm.createContext({ localStorage: storage, resolveApiBase: () => '', URLSearchParams });
  vm.runInContext(
    src
      .replace(/^import .*;$/gm, '')
      .replace(/import.meta.env.VITE_\w+/g, "''")
      .replaceAll('export ', '') + '\nglobalThis.sessionClient={getToken,setToken};',
    sandbox,
  );
  return sandbox.sessionClient;
}

test('a rejected storage write never restores the previous account in the current tab', async () => {
  const denied = () => {
    throw new Error('storage full');
  };
  const client = await sessionClient({ getItem: () => 'old', setItem: denied, removeItem: denied });
  client.setToken('new');
  assert.equal(client.getToken(), 'new');
  client.setToken(null);
  assert.equal(client.getToken(), null);
});

test('when storage is available, changes in other tabs are visible', async () => {
  let current = null;
  const client = await sessionClient({
    getItem: () => current,
    setItem: (_, value) => {
      current = value;
    },
    removeItem: () => {
      current = null;
    },
  });
  client.setToken('own');
  current = 'other';
  assert.equal(client.getToken(), 'other');
  current = null;
  assert.equal(client.getToken(), null);
});
