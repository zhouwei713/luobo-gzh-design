import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApplication } from '../application.mjs';

test('user custom assets require auth, isolate users, and merge local + cloud items', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gzh-user-assets-test-'));
  const app = await createApplication({
    dataDir: join(dir, 'data'),
    staticDir: join(dir, 'static'),
    publicUrl: 'http://127.0.0.1:0',
    config: { NODE_ENV: 'development' },
  });
  const server = createServer(app.handle);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const registerAndGetToken = async (email) => {
    const res = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'Password123' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    return body.token;
  };

  try {
    // 1. Unauthenticated access rejected
    const unauth = await fetch(`${base}/api/user-assets?kind=custom_card`);
    assert.equal(unauth.status, 401);

    const tokenA = await registerAndGetToken('alice@example.com');
    const tokenB = await registerAndGetToken('bob@example.com');

    // 2. User A upserts a custom card
    const putRes = await fetch(`${base}/api/user-assets/custom_card/cc_1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: '萝卜点阵片头',
        payload: { kind: 'custom', template: 'walker', title: '萝卜AI笔记' },
        updatedAt: '2026-12-23T10:00:00.000Z',
      }),
    });
    assert.equal(putRes.status, 200);

    // 3. Batch sync merges a newer local item + keeps cloud-only item
    const syncRes = await fetch(`${base}/api/user-assets/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        kind: 'custom_card',
        items: [
          {
            id: 'cc_2',
            name: '引导关注条',
            payload: { kind: 'custom', template: 'follow', title: '欢迎关注' },
            updatedAt: '2026-12-23T11:00:00.000Z',
          },
        ],
      }),
    });
    assert.equal(syncRes.status, 200);
    const synced = await syncRes.json();
    assert.equal(synced.items.length, 2);
    assert.equal(synced.items[0].id, 'cc_2');
    assert.equal(synced.items[1].id, 'cc_1');

    // 4. User B is isolated from User A
    const bobList = await (
      await fetch(`${base}/api/user-assets?kind=custom_card`, {
        headers: { Authorization: `Bearer ${tokenB}` },
      })
    ).json();
    assert.equal(bobList.items.length, 0);

    // Bob attempting to delete Alice's asset has no effect on Alice
    await fetch(`${base}/api/user-assets/custom_card/cc_1`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const aliceList = await (
      await fetch(`${base}/api/user-assets?kind=custom_card`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      })
    ).json();
    assert.equal(aliceList.items.length, 2);

    // 5. Alice deletes her own asset
    const delRes = await fetch(`${base}/api/user-assets/custom_card/cc_1`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(delRes.status, 200);
    const aliceAfter = await (
      await fetch(`${base}/api/user-assets?kind=custom_card`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      })
    ).json();
    assert.equal(aliceAfter.items.length, 1);
    assert.equal(aliceAfter.items[0].id, 'cc_2');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
