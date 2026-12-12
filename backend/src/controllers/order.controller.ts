import { Request, Response } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { checkVisit } from '../utils/visit.js';
import prisma from '../config/prisma.js';
import { emitToCashier, emitToTable, emitToAll, emitToVisit } from '../socket/index.js';
import { visitKey } from '../utils/visit.js';
import { AppError, normalizeTableNumber } from '../utils/http.js';
import {
  orderInclude,
  serializeOrder,
  serializeStaffOrder,
  recalcOrderTotals,
  buildOrderItems,
  generateOrderNumber,
  isOrderActive,
  assertEditable,
  FullOrder,
} from '../utils/orderHelpers.js';

// ─── Skema validasi ──────────────────────────────────────────────────────

const itemInputSchema = z.object({
  menuItemId: z.coerce.string().min(1, 'ID menu wajib diisi'),
  expectedPrice: z.number().int().nonnegative().optional(),
  quantity: z.number().int().min(1, 'Jumlah minimal 1').max(99, 'Jumlah maksimal 99'),
  note: z.string().max(200, 'Catatan maksimal 200 karakter').optional(),
});

const createOrderSchema = z.object({
  tableNumber: z.coerce.string().min(1, 'Nomor meja wajib diisi'),
  customerNotes: z.string().max(300).optional(),
  // Harga/nama dari client diabaikan; server mengambil dari database
  items: z.array(itemInputSchema).min(1, 'Pesanan minimal berisi 1 item').max(50),
});

const addItemsSchema = z.object({
  items: z.array(itemInputSchema).min(1).max(50),
});

const updateItemSchema = z
  .object({
    quantity: z.number().int().min(0).max(99).optional(), // 0 = hapus item
    note: z.string().max(200).nullable().optional(),
  })
  .refine((d) => d.quantity !== undefined || d.note !== undefined, {
    message: 'Isi quantity atau note',
  });

const updatePaymentSchema = z.object({
  paymentMethod: z.enum(['CASH', 'TRANSFER']),
  paymentBillStatus: z.literal('LUNAS'),
  expectedTotal: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
});

const listQuerySchema = z.object({
  status: z.enum(['MENUNGGU_KONFIRMASI', 'DIPROSES', 'DISAJIKAN', 'SELESAI', 'DIBATALKAN']).optional(),
  payment: z.enum(['BELUM_BAYAR', 'LUNAS']).optional(),
  search: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

// ─── Helper broadcast ────────────────────────────────────────────────────

function broadcastOrderUpdated(order: FullOrder) {
  const payload = serializeOrder(order);
  emitToCashier('order_updated', payload);
  emitToTable(order.table.number, 'order_updated', payload);
}

function broadcastTableStatus(table: { id: number; number: string }, status: string) {
  emitToAll('table_status_changed', { tableId: table.id, tableNumber: table.number, status });
}

async function findOrderOr404(id: string, db: Prisma.TransactionClient = prisma) {
  const order = await db.order.findUnique({ where: { id }, include: orderInclude });
  if (!order) throw new AppError(404, 'Pesanan tidak ditemukan');
  return order;
}

// Serialize staff writes with QR add-ons, which also lock the table first.
async function lockOrder(tx: Prisma.TransactionClient, order: FullOrder) {
  await tx.$queryRaw`SELECT id FROM tables WHERE id = ${order.tableId} FOR UPDATE`;
  const current = await findOrderOr404(order.id, tx);
  if (current.tableId !== order.tableId) throw new AppError(409, 'Pesanan pindah meja. Muat ulang dashboard.');
  return current;
}

/** Jalankan ulang transaksi jika nomor pesanan bentrok (2 pesanan masuk bersamaan) */
async function withOrderNumberRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      const isDuplicate = err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
      if (!isDuplicate || i >= attempts) throw err;
    }
  }
}

// ─── PUBLIK: pelanggan dari web meja ─────────────────────────────────────

/**
 * POST /api/orders
 * Pelanggan mengirim pesanan. Jika meja masih punya pesanan aktif (belum bayar),
 * item baru ditambahkan ke pesanan itu (add-on) sehingga satu meja = satu tagihan.
 */
export const createOrder = async (req: Request, res: Response) => {
  const data = createOrderSchema.parse(req.body);
  const submissionId = z.string().uuid().parse(req.get('Idempotency-Key')).toLowerCase();
  const visitToken = req.get('X-Table-Visit') ?? '';
  const payloadHash = createHash('sha256').update(JSON.stringify(data)).digest('hex');
  const tableNumber = normalizeTableNumber(data.tableNumber);

  const table = await prisma.table.findUnique({ where: { number: tableNumber }, include: { currentOrder: true } });
  if (!table) throw new AppError(404, `Meja ${tableNumber} tidak ditemukan`);

  checkVisit(req, table);

  const { order, isAddOn, replayed } = await withOrderNumberRetry(() =>
    prisma.$transaction(async (tx) => {
      const now = new Date();
      await tx.$queryRaw`SELECT id FROM tables WHERE id = ${table.id} FOR UPDATE`;
      const locked = await tx.table.findUniqueOrThrow({ where: { id: table.id }, include: { currentOrder: true } });
      checkVisit(req, locked);
      // Periksa sebelum validasi menu: harga dan stok bisa berubah setelah kiriman pertama tersimpan.
      const prior = await tx.orderSubmission.findUnique({ where: { id: submissionId }, include: { order: { include: orderInclude } } });
      if (prior) {
        if (prior.visitToken !== visitToken || prior.payloadHash !== payloadHash) {
          throw new AppError(409, 'Kiriman ini tidak cocok dengan pesanan yang sedang diperiksa.');
        }
        return { order: prior.order, isAddOn: false, replayed: true };
      }
      const items = await buildOrderItems(tx, data.items);
      const isAddOn = !!locked.currentOrder && isOrderActive(locked.currentOrder);
      if (locked.currentOrder && !isAddOn) throw new AppError(409, 'Tunggu kasir mengosongkan meja sebelum memulai pesanan baru.');

      let orderId: string;
      if (isAddOn) {
        orderId = locked.currentOrder!.id;
        await tx.order.update({
          where: { id: orderId },
          // Ada tambahan pesanan -> kasir perlu konfirmasi lagi
          data: {
            status: 'MENUNGGU_KONFIRMASI',
            ...(data.customerNotes ? { customerNotes: data.customerNotes } : {}),
          },
        });
      } else {
        const created = await tx.order.create({
          data: {
            orderNumber: await generateOrderNumber(tx),
            tableId: table.id,
            orderSource: 'EMENU',
            customerNotes: data.customerNotes,
          },
        });
        orderId = created.id;
      }

      await tx.table.update({
        where: { id: table.id },
        data: {
          status: 'BARU_PESAN',
          activeSince: isAddOn ? undefined : now,
          currentOrderId: orderId,
        },
      });

      await tx.orderSubmission.create({ data: { id: submissionId, orderId, visitToken, payloadHash, isAddOn, customerNotes: data.customerNotes } });
      await tx.orderItem.createMany({ data: items.map(i => ({ ...i, orderId, submissionId })) });
      return { order: await recalcOrderTotals(tx, orderId), isAddOn, replayed: false };
    })
  );

  const payload = serializeOrder(order);
  if (!replayed) {
    emitToCashier('new_order', { ...payload, isAddOn });
    broadcastTableStatus(table, 'BARU_PESAN');
  }

  return res.status(replayed ? 200 : 201).json({
    success: true,
    message: replayed ? 'Pesanan sudah tercatat di kasir' : isAddOn ? 'Tambahan pesanan berhasil dikirim ke kasir' : 'Pesanan berhasil dikirim ke kasir',
    data: payload,
  });
};

/**
 * GET /api/orders/table/:tableNumber/active
 * Web pelanggan melihat pesanan aktif mejanya sendiri (halaman Status).
 */
export const getActiveOrderForTable = async (req: Request, res: Response) => {
  const tableNumber = normalizeTableNumber(req.params.tableNumber);
  const table = await prisma.table.findUnique({
    where: { number: tableNumber },
    include: { currentOrder: { include: orderInclude } },
  });
  if (!table) throw new AppError(404, `Meja ${tableNumber} tidak ditemukan`);

  const order = table.currentOrder;
  checkVisit(req, table);
  return res.json({
    success: true,
    data: order && order.status !== 'DIBATALKAN' ? serializeOrder(order) : null,
  });
};

// ─── KASIR ───────────────────────────────────────────────────────────────

/** GET /api/orders — log pesanan dengan filter */
export const getOrders = async (req: Request, res: Response) => {
  const q = listQuerySchema.parse(req.query);

  const where: Prisma.OrderWhereInput = {};
  if (q.status) where.status = q.status;
  if (q.payment) where.paymentBillStatus = q.payment;
  if (q.from || q.to) where.createdAt = { gte: q.from, lte: q.to };
  if (q.search?.trim()) {
    const s = q.search.trim();
    where.OR = [
      { orderNumber: { contains: s } },
      { table: { number: { contains: s } } },
      { items: { some: { name: { contains: s } } } },
    ];
  }

  const orders = await prisma.order.findMany({
    where,
    take: q.limit,
    orderBy: { createdAt: 'desc' },
    include: orderInclude,
  });

  return res.json({ success: true, data: orders.map(serializeStaffOrder) });
};

/** GET /api/orders/:id */
export const getOrderById = async (req: Request, res: Response) => {
  const order = await findOrderOr404(req.params.id);
  return res.json({ success: true, data: serializeStaffOrder(order) });
};

/** POST /api/orders/kasir — kasir membuat / menambah pesanan manual untuk meja */
export const createOrderByKasir = async (req: Request, res: Response) => {
  const data = createOrderSchema.parse(req.body);
  const tableNumber = normalizeTableNumber(data.tableNumber);

  const table = await prisma.table.findUnique({ where: { number: tableNumber }, include: { currentOrder: true } });
  if (!table) throw new AppError(404, `Meja ${tableNumber} tidak ditemukan`);

  const isAddOn = !!table.currentOrder && isOrderActive(table.currentOrder);

  const items = await buildOrderItems(prisma, data.items);

  const order = await withOrderNumberRetry(() =>
    prisma.$transaction(async (tx) => {
      let orderId: string;

      if (isAddOn) {
        orderId = table.currentOrder!.id;
        await tx.orderItem.createMany({ data: items.map((i) => ({ ...i, orderId })) });
      } else {
        const created = await tx.order.create({
          data: {
            orderNumber: await generateOrderNumber(tx),
            tableId: table.id,
            orderSource: 'KASIR',
            customerNotes: data.customerNotes,
            // Input oleh kasir dianggap langsung terkonfirmasi
            status: 'DIPROSES',
            confirmedAt: new Date(),
            items: { create: items },
          },
        });
        orderId = created.id;
        await tx.table.update({
          where: { id: table.id },
          data: { status: 'TERISI_BELUM_BAYAR', activeSince: new Date(), currentOrderId: orderId },
        });
      }

      return recalcOrderTotals(tx, orderId);
    })
  );

  broadcastOrderUpdated(order);
  if (!isAddOn) broadcastTableStatus(table, 'TERISI_BELUM_BAYAR');

  return res.status(201).json({ success: true, message: 'Pesanan kasir tersimpan', data: serializeOrder(order) });
};

/** POST /api/orders/:id/items — kasir menambah item ke pesanan */
export const addOrderItems = async (req: Request, res: Response) => {
  const { items } = addItemsSchema.parse(req.body);
  const existing = await findOrderOr404(req.params.id);
  assertEditable(existing);

  const built = await buildOrderItems(prisma, items);

  const order = await prisma.$transaction(async (tx) => {
    const current = await lockOrder(tx, existing);
    assertEditable(current);
    const cashierItems = current.items.filter(i => !i.submissionId);
    for (const item of built) {
      const same = cashierItems.find(i =>
        i.menuItemId === item.menuItemId && i.unitPrice === item.unitPrice && i.note === item.note
      );
      if (!same) {
        cashierItems.push(await tx.orderItem.create({ data: { ...item, orderId: current.id } }));
        continue;
      }
      const quantity = same.quantity + item.quantity;
      if (quantity > 99) throw new AppError(409, 'Jumlah maksimal 99 porsi per item.');
      const subtotal = same.unitPrice * BigInt(quantity);
      await tx.orderItem.update({ where: { id: same.id }, data: { quantity, subtotal } });
      same.quantity = quantity;
    }
    return recalcOrderTotals(tx, existing.id);
  });

  broadcastOrderUpdated(order);
  return res.status(201).json({ success: true, message: 'Item ditambahkan', data: serializeOrder(order) });
};

/** PATCH /api/orders/:id/items/:itemId — ubah porsi / catatan dapur (quantity 0 = hapus item) */
export const updateOrderItem = async (req: Request, res: Response) => {
  const data = updateItemSchema.parse(req.body);
  const existing = await findOrderOr404(req.params.id);
  assertEditable(existing);

  const order = await prisma.$transaction(async (tx) => {
    const current = await lockOrder(tx, existing);
    assertEditable(current);
    const item = current.items.find(i => i.id === req.params.itemId);
    if (!item) throw new AppError(404, 'Item tidak ditemukan pada pesanan ini');
    if (data.quantity === 0 && current.items.length === 1) throw new AppError(409, 'Item terakhir tidak bisa dihapus.');
    if (data.quantity === 0) {
      await tx.orderItem.delete({ where: { id: item.id } });
    } else {
      const quantity = data.quantity ?? item.quantity;
      await tx.orderItem.update({
        where: { id: item.id },
        data: {
          quantity,
          subtotal: item.unitPrice * BigInt(quantity),
          ...(data.note !== undefined ? { note: data.note?.trim() || null } : {}),
        },
      });
    }
    return recalcOrderTotals(tx, existing.id);
  });

  broadcastOrderUpdated(order);
  return res.json({ success: true, message: 'Pesanan diperbarui', data: serializeOrder(order) });
};

/** PATCH /api/orders/:id/confirm — kasir konfirmasi & kirim ke dapur */
export const confirmOrder = async (req: Request, res: Response) => {
  const { submissionIds } = z.object({ submissionIds: z.array(z.string().uuid()).min(1).optional() }).parse(req.body ?? {});
  const existing = await findOrderOr404(req.params.id);
  assertEditable(existing);

  const { order, tableStatus } = await prisma.$transaction(async (tx) => {
    const current = await lockOrder(tx, existing);
    assertEditable(current);
    const pending = current.submissions.filter(s => !s.confirmedAt);
    const selected = new Set(submissionIds ?? []);
    if ((pending.length && !selected.size) || [...selected].some(id => !pending.some(s => s.id === id))) {
      throw new AppError(409, 'Tinjau kiriman yang masih menunggu sebelum mengonfirmasi.');
    }
    const now = new Date();
    if (selected.size) await tx.orderSubmission.updateMany({ where: { orderId: current.id, id: { in: [...selected] } }, data: { confirmedAt: now } });
    const waiting = pending.some(s => !selected.has(s.id));
    const tableStatus = waiting ? 'BARU_PESAN' : 'TERISI_BELUM_BAYAR';
    const updated = await tx.order.update({
      where: { id: existing.id },
      data: { status: waiting ? 'MENUNGGU_KONFIRMASI' : 'DIPROSES', confirmedAt: now },
      include: orderInclude,
    });
    if (current.table.currentOrderId === current.id) {
      await tx.table.update({ where: { id: existing.tableId }, data: { status: tableStatus } });
    }
    return { order: updated, tableStatus };
  });

  emitToTable(order.table.number, 'order_confirmed', {
    orderId: order.id,
    orderNumber: order.orderNumber,
    tableNumber: order.table.number,
    status: order.status,
    confirmedAt: order.confirmedAt,
  });
  broadcastOrderUpdated(order);
  broadcastTableStatus(order.table, tableStatus);

  return res.json({
    success: true,
    message: `Pesanan ${order.orderNumber} dikonfirmasi dan dikirim ke dapur`,
    data: serializeStaffOrder(order),
  });
};

/** PATCH /api/orders/:id/payment — catat pembayaran tunai atau transfer */
export const updatePayment = async (req: Request, res: Response) => {
  const { paymentMethod, paymentBillStatus, expectedTotal } = updatePaymentSchema.parse(req.body);
  const existing = await findOrderOr404(req.params.id);

  const { order, replayed } = await prisma.$transaction(async (tx) => {
    const current = await lockOrder(tx, existing);
    if (current.total !== BigInt(expectedTotal)) throw new AppError(409, 'Total berubah. Periksa tagihan terbaru.');
    if (current.paymentBillStatus === 'LUNAS') {
      if (current.paymentMethod !== paymentMethod) throw new AppError(409, 'Pembayaran sudah tercatat dengan metode lain.');
      return { order: current, replayed: true };
    }
    if (current.table.currentOrderId !== current.id || current.status === 'DIBATALKAN') {
      throw new AppError(409, 'Pesanan ini tidak lagi aktif.');
    }
    if (current.status === 'MENUNGGU_KONFIRMASI') throw new AppError(409, 'Konfirmasi pesanan terlebih dahulu sebelum menandai lunas');
    const updated = await tx.order.update({
      where: { id: existing.id },
      data: {
        paymentMethod,
        paymentBillStatus,
        status: current.status === 'DISAJIKAN' ? 'SELESAI' : current.status,
        paidAt: new Date(),
      },
      include: orderInclude,
    });
    await tx.table.update({ where: { id: current.tableId }, data: { status: 'TERISI_LUNAS' } });
    return { order: updated, replayed: false };
  });

  if (replayed) return res.json({ success: true, message: 'Pembayaran sudah tercatat', data: serializeOrder(order) });
  emitToTable(order.table.number, 'payment_completed', {
    orderId: order.id,
    orderNumber: order.orderNumber,
    paymentMethod,
    paymentBillStatus,
    total: Number(order.total),
    paidAt: order.paidAt,
  });
  broadcastOrderUpdated(order);
  broadcastTableStatus(order.table, 'TERISI_LUNAS');

  return res.json({
    success: true,
    message: `Pembayaran ${order.orderNumber}: Lunas (${paymentMethod})`,
    data: serializeOrder(order),
  });
};

/** PATCH /api/orders/:id/serve — tandai pesanan sudah disajikan / diantar ke meja */
export const serveOrder = async (req: Request, res: Response) => {
  const existing = await findOrderOr404(req.params.id);
  const order = await prisma.$transaction(async tx => {
    const current = await lockOrder(tx, existing);
    if (current.status !== 'DIPROSES') throw new AppError(409, 'Hanya pesanan yang sedang diproses bisa ditandai disajikan.');
    return tx.order.update({
      where: { id: current.id },
      data: { status: current.paymentBillStatus === 'LUNAS' ? 'SELESAI' : 'DISAJIKAN' },
      include: orderInclude,
    });
  });

  emitToTable(order.table.number, 'order_served', {
    orderId: order.id,
    orderNumber: order.orderNumber,
    tableNumber: order.table.number,
    status: order.status,
    paymentBillStatus: order.paymentBillStatus,
  });
  broadcastOrderUpdated(order);

  return res.json({
    success: true,
    message: `Pesanan ${order.orderNumber} ditandai sudah disajikan`,
    data: serializeOrder(order),
  });
};

/** PATCH /api/orders/:id/cancel — batalkan pesanan yang belum dibayar */
export const cancelOrder = async (req: Request, res: Response) => {
  const existing = await findOrderOr404(req.params.id);
  assertEditable(existing);
  // Simpan kunci kunjungan SEBELUM dibatalkan: setelah itu visitVersion naik,
  // sehingga room pelanggan lama tidak bisa lagi ditemukan lewat emitToTable.
  const oldVisit = visitKey(existing.table);

  const { order, isCurrent } = await prisma.$transaction(async (tx) => {
    const current = await lockOrder(tx, existing);
    assertEditable(current);
    const isCurrent = current.table.currentOrderId === current.id;
    const updated = await tx.order.update({
      where: { id: existing.id },
      data: { status: 'DIBATALKAN' },
      include: orderInclude,
    });
    if (isCurrent) {
      await tx.serviceRequest.updateMany({ where: { tableId: current.tableId, status: { in: ['MENUNGGU', 'DIKONFIRMASI'] } }, data: { status: 'SELESAI' } });
      await tx.table.update({
        where: { id: existing.tableId },
        data: { status: 'KOSONG', activeSince: null, currentOrderId: null, visitVersion: { increment: 1 } },
      });
    }
    return { order: updated, isCurrent };
  });

  broadcastOrderUpdated(order);
  if (isCurrent) broadcastTableStatus(order.table, 'KOSONG');
  // Beri tahu pelanggan di meja tersebut
  emitToVisit(oldVisit, 'order_cancelled', { orderId: order.id, orderNumber: order.orderNumber });

  return res.json({ success: true, message: `Pesanan ${order.orderNumber} dibatalkan`, data: serializeOrder(order) });
};
