const express = require('express');
const router = express.Router();
const requireAdmin = require('../middlewares/requireAdmin');
const adminController = require('../controllers/adminController');

// All admin routes are protected
router.use(requireAdmin);

router.get('/cancel-requests', adminController.getCancelRequests);

router.post('/cancel-requests/:id/approve', adminController.approveCancelRequest);

router.post('/cancel-requests/:id/reject', adminController.rejectCancelRequest);

router.get('/reschedule-requests', adminController.getRescheduleRequests);

router.post('/reschedule-requests/:id/approve', adminController.approveRescheduleRequest);

router.post('/reschedule-requests/:id/reject', adminController.rejectRescheduleRequest);

router.get('/transactions', adminController.getTransactions);

// Agent management
router.get('/agents', adminController.getAgentsPage);
router.post('/agents/promote', adminController.promoteAgent);
router.post('/agents/:userId/revoke', adminController.revokeAgent);

router.get('/agents/search-users', adminController.searchUsersForAgent);

// Support Tickets
router.get('/support', adminController.getSupportTicketsPage);
router.get('/support/tickets', adminController.getSupportTicketsJson);

module.exports = router;