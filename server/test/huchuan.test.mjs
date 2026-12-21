import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApplication } from '../application.mjs';

test('huchuan space join, CRUD, file download, and expiry cleanup', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gzh-huchuan-test-'));
  const app = await createApplication({
    dataDir: join(dir, 'data'),
    staticDir: join(dir, 'static'),
    publicUrl: 'http://127.0.0.1:0',
    config: { NODE_ENV: 'production', HUCHUAN_ITEM_TTL_HOURS: '24', HUCHUAN_MAX_UPLOAD_MB: '5' },
  });
  const server = createServer(app.handle);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}/api/huchuan`;

  try {
    // 1. Join space
    const joinRes = await fetch(`${base}/spaces/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessCode: 'team-demo-01' }),
    });
    assert.equal(joinRes.status, 200);
    const joinBody = await joinRes.json();
    assert.equal(joinBody.ok, true);
    assert.equal(joinBody.data.spaceId, 'team-demo-01');

    // 2. Create text item
    const textRes = await fetch(`${base}/spaces/team-demo-01/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'text', title: '测试备忘', content: 'Hello Huchuan' }),
    });
    assert.equal(textRes.status, 201);
    const textItem = (await textRes.json()).data;
    assert.equal(textItem.type, 'text');
    assert.equal(textItem.content, 'Hello Huchuan');

    // 3. Create link item
    const linkRes = await fetch(`${base}/spaces/team-demo-01/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'link', title: '参考链接', url: 'https://example.com/demo' }),
    });
    assert.equal(linkRes.status, 201);
    const linkItem = (await linkRes.json()).data;
    assert.equal(linkItem.url, 'https://example.com/demo');

    // 4. Upload file with UTF-8 Chinese filename
    const form = new FormData();
    form.append('type', 'file');
    form.append('title', '中文附件');
    form.append('file', new File([Buffer.from('hello world 123')], '测试文档.txt', { type: 'text/plain' }));
    const fileRes = await fetch(`${base}/spaces/team-demo-01/items`, { method: 'POST', body: form });
    assert.equal(fileRes.status, 201);
    const fileItem = (await fileRes.json()).data;
    assert.equal(fileItem.file_name, '测试文档.txt');
    assert.equal(fileItem.size, 15);

    // 5. Download uploaded file and check Content-Disposition & body
    const dlRes = await fetch(`${base}/items/${encodeURIComponent(fileItem.id)}/download?download=1`);
    assert.equal(dlRes.status, 200);
    assert.match(dlRes.headers.get('content-disposition') || '', /^attachment;/);
    assert.match(dlRes.headers.get('content-disposition') || '', /filename\*=UTF-8''/);
    assert.equal(await dlRes.text(), 'hello world 123');

    // 6. List items
    const listRes = await fetch(`${base}/spaces/team-demo-01/items`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.data.length, 3);

    // 7. Delete file item and ensure download returns 404
    const delRes = await fetch(`${base}/items/${encodeURIComponent(fileItem.id)}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    const afterDelDl = await fetch(`${base}/items/${encodeURIComponent(fileItem.id)}/download`);
    assert.equal(afterDelDl.status, 404);

    // 8. Expiry cleanup
    await app.db
      .prepare('UPDATE huchuan_items SET expires_at = ? WHERE id = ?')
      .bind('2000-01-01T00:00:00.000Z', textItem.id)
      .run();
    const removed = await app.huchuan.cleanupExpired();
    assert.equal(removed, 1);

    const afterCleanupList = await (await fetch(`${base}/spaces/team-demo-01/items`)).json();
    assert.equal(afterCleanupList.data.length, 1);
    assert.equal(afterCleanupList.data[0].id, linkItem.id);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
