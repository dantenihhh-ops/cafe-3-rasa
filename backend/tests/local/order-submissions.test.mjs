import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

test('cashier confirms only the reviewed customer submissions', async () => {
  const call = async (path, method = 'GET', body, headers = {}) => {
    const r = await fetch('http://127.0.0.1:5010/api' + path, {
      method, headers: { 'Content-Type': 'application/json', ...headers },
      body: body && JSON.stringify(body),
    });
    return { status: r.status, ...(await r.json()) };
  };
  const login = await call('/auth/login', 'POST', { username: 'kasir', password: 'kasir123' });
  const auth = { Authorization: `Bearer ${login.data.token}` };
  const staff = (path, method, body) => call(path, method, body, auth);
  const table = (await staff('/tables')).data.find(t => t.number === '11');
  assert.equal(table.status, 'KOSONG');
  const visit = await call('/tables/11/visit');
  const help = await call('/requests', 'POST', { tableNumber: '11', message: 'Panggil pelayan' }, { 'X-Table-Visit': visit.token });
  assert.equal(help.status, 201);
  assert.ok((await staff('/requests')).data.some(r => r.id === help.data.id));
  const menuItemId = (await call('/menu?availableOnly=true')).data[0].id;
  const send = (id, note) => call('/orders', 'POST', { tableNumber: '11', items: [{ menuItemId, quantity: 1, note }] }, {
    'X-Table-Visit': visit.token, 'Idempotency-Key': id,
  });
  const ids = Array.from({ length: 3 }, randomUUID);
  const first = await send(ids[0], 'awal');
  assert.equal(first.status, 201);
  const path = `/orders/${first.data.id}`;
  try {
    assert.equal((await send(ids[1], 'tanpa es')).status, 201);
    assert.equal((await send(ids[2], 'tanpa gula')).status, 201);
    assert.equal((await send(ids[2], 'tanpa gula')).status, 200);
    assert.equal(first.data.submissions, undefined);
    const detail = (await staff(path)).data;
    assert.equal(detail.itemCount, 3);
    const byId = new Map(detail.submissions.map(s => [s.id, s]));
    for (const [i, note] of ['awal', 'tanpa es', 'tanpa gula'].entries()) {
      assert.equal(byId.get(ids[i]).isAddOn, i > 0);
      assert.deepEqual(byId.get(ids[i]).items.map(x => x.note), [note]);
    }
    assert.equal((await staff(path + '/confirm', 'PATCH')).status, 409);
    assert.equal((await staff(path + '/confirm', 'PATCH', { submissionIds: ids.slice(0, 2) })).status, 200);
    const partial = (await staff(path)).data;
    assert.equal(partial.status, 'MENUNGGU_KONFIRMASI');
    assert.deepEqual(partial.submissions.filter(s => !s.confirmedAt).map(s => s.id), [ids[2]]);
    assert.equal((await staff(path + '/confirm', 'PATCH', { submissionIds: [ids[2]] })).data.status, 'DIPROSES');
    // A matching cashier addition must not increase the quantity in an already confirmed QR batch.
    const added = await staff(path + '/items', 'POST', { items: [{ menuItemId, quantity: 1, note: 'awal' }] });
    assert.equal(added.status, 201);
    const after = (await staff(path)).data;
    assert.equal(after.itemCount, 4);
    assert.equal(after.submissions.find(s => s.id === ids[0]).items[0].quantity, 1);
  } finally {
    assert.equal((await staff(path + '/cancel', 'PATCH')).status, 200);
  }
  assert.ok(!(await staff('/requests')).data.some(r => r.id === help.data.id));
  assert.equal((await staff(`/requests/${help.data.id}/respond`, 'PATCH', { responseMessage: 'Staf menuju meja' })).status, 409);
});
