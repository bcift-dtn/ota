const express = require('express');
const router = express.Router();
const requireAccounting = require('../middlewares/requireAccounting');
const accountingController = require('../controllers/accountingController');

// Protect all accounting routes
router.use(requireAccounting);

router.get('/', accountingController.getSettlementDashboard);
router.get('/export', accountingController.exportSettlementCSV);
router.get('/refunds', accountingController.getRefundsDashboard);

router.post('/refunds/:id/complete', accountingController.completeRefund);

router.patch('/orders/:orderId/status', accountingController.updateSettlementStatus);

router.post('/orders/batch-status', accountingController.updateBatchSettlementStatus);

router.get('/topups', accountingController.getTopupsDashboard);
router.post('/topups/:id/approve', accountingController.approveTopup);
router.post('/topups/:id/reject', accountingController.rejectTopup);

module.exports = router;