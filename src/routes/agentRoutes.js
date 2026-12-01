const express = require('express');
const router = express.Router();
const requireAgent = require('../middlewares/requireAgent');
const upload = require('../middlewares/upload');
const agentController = require('../controllers/agentController');

router.use(requireAgent);

router.get('/', (req, res) => res.redirect('/agent/wallet'));
router.get('/wallet', agentController.getWalletPage);
router.post('/wallet/topup', (req, res, next) => {
  upload.single('proofFile')(req, res, (err) => {
    if (err) {
      return res.redirect(`/agent/wallet?error=${encodeURIComponent(err.message)}`);
    }
    next();
  });
}, agentController.submitTopupRequest);

module.exports = router;