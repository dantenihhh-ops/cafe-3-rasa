import { Router } from 'express';
import prisma from '../config/prisma.js';
import { checkVisit, visitKey } from '../utils/visit.js';
import {
  getTables,
  updateTableStatus,
  clearTable,
  moveTable,
  createTable,
  updateTable,
  deleteTable,
} from '../controllers/table.controller.js';
import { kasirOnly, adminOnly } from '../middlewares/auth.js';
import { asyncHandler as h } from '../utils/http.js';

const router = Router();

router.get('/:number/visit', h(async (req, res) => {
  const table = await prisma.table.findUnique({ where: { number: req.params.number }, include: { currentOrder: true } });
  if (!table) return res.status(404).json({ message: 'Meja tidak ditemukan. Periksa QR meja.' });
  if (req.get('X-Table-Visit')) checkVisit(req, table);
  res.set('Cache-Control', 'no-store');
  return res.json({ token: visitKey(table), canBill: !!table.currentOrder && table.currentOrder.paymentBillStatus === 'BELUM_BAYAR' && table.currentOrder.status !== 'DIBATALKAN' });
}));

// Kasir
router.get('/', ...kasirOnly, h(getTables));
router.patch('/:id/status', ...kasirOnly, h(updateTableStatus));
router.post('/:id/clear', ...kasirOnly, h(clearTable));
router.post('/:id/move', ...kasirOnly, h(moveTable));

// Admin
router.post('/', ...adminOnly, h(createTable));
router.patch('/:id', ...adminOnly, h(updateTable));
router.delete('/:id', ...adminOnly, h(deleteTable));

export default router;
