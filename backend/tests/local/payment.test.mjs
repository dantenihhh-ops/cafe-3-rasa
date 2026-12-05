import test from 'node:test';
import assert from 'node:assert/strict';

const base = 'http://127.0.0.1:5010/api';

test('payment checks the reviewed total and preserves the first confirmed payment', async () => {
  let token;
  const call = async (path, method = 'GET', body) => {
    const response = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, ...(await response.json()) };
  };
  const login = await call('/auth/login', 'POST', { username: 'kasir', password: 'kasir123' });
  assert.equal(login.status, 200);
  token = login.data.token;
  const table = (await call('/tables')).data.find(t => t.number === '11');
  assert.equal(table.status, 'KOSONG', 'use an empty local test table');
  const item = { menuItemId: (await call('/menu?availableOnly=true')).data[0].id, quantity: 1 };
  const created = await call('/orders/kasir', 'POST', { tableNumber: table.number, items: [item] });
  assert.equal(created.status, 201);
  const path = `/orders/${created.data.id}`;
  const pay = (total, paymentMethod = 'TRANSFER') => call(path + '/payment', 'PATCH', {
    paymentBillStatus: 'LUNAS', paymentMethod, expectedTotal: total,
  });
  try {
    const updated = await call(path + '/items', 'POST', { items: [item] });
    assert.equal(updated.status, 201);
    assert.deepEqual(updated.data.items.map(row => row.quantity), [2]);
    assert.equal(updated.data.items[0].id, created.data.items[0].id);
    assert.equal(updated.data.items[0].subtotal, created.data.items[0].subtotal * 2);
    const withNote = await call(path + '/items', 'POST', { items: [{ ...item, note: 'Tanpa sambal' }] });
    assert.equal(withNote.status, 201);
    assert.deepEqual(withNote.data.items.map(row => [row.quantity, row.note]), [[2, null], [1, 'Tanpa sambal']]);
    assert.equal((await pay(created.data.total)).status, 409);
    assert.equal((await call(path)).data.paymentBillStatus, 'BELUM_BAYAR');
    const total = withNote.data.total;
    const attempts = await Promise.all([pay(total), pay(total)]);
    assert.deepEqual(attempts.map(r => r.status), [200, 200]);
    assert.ok(attempts[0].data.paidAt);
    assert.equal(attempts[0].data.paidAt, attempts[1].data.paidAt);
    assert.equal((await pay(total, 'CASH')).status, 409);
    const checked = (await call(path)).data;
    assert.equal(checked.paymentMethod, 'TRANSFER');
    assert.equal(checked.paidAt, attempts[0].data.paidAt);
    assert.equal((await call(path + '/serve', 'PATCH')).status, 200);
    assert.equal((await call(`/tables/${table.id}/clear`, 'POST')).status, 200);
    const historical = (await call(path)).data;
    assert.equal(historical.status, 'SELESAI');
    assert.equal(historical.paidAt, checked.paidAt);
  } finally {
    const order = (await call(path)).data;
    const current = (await call('/tables')).data.find(t => t.id === table.id).currentOrder;
    if (current?.id === order.id && order.paymentBillStatus === 'LUNAS') {
      if (order.status !== 'SELESAI') assert.equal((await call(path + '/serve', 'PATCH')).status, 200);
      assert.equal((await call(`/tables/${table.id}/clear`, 'POST')).status, 200);
    } else if (current?.id === order.id) assert.equal((await call(path + '/cancel', 'PATCH')).status, 200);
  }
});
