const agentModel = require('../models/agentModel');
const { uploadFile } = require('../services/storageService');

const getWalletPage = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const tab = req.query.tab === 'topups' ? 'topups' : 'transactions';

    const wallet = await agentModel.getOrCreateAgentWallet(userId);
    const [profile, transactions, topups] = await Promise.all([
      agentModel.getAgentProfileByUserId(userId),
      agentModel.getWalletTransactions(wallet.id),
      agentModel.getAgentTopupRequests(userId)
    ]);

    const pendingTopups = topups.filter(t => t.status === 'pending');
    const pendingTotal = pendingTopups.reduce((sum, t) => sum + Number(t.amount), 0);

    return res.render('pages/agent/wallet', {
      activeMenu: 'agent-wallet',
      tab,
      wallet,
      profile,
      transactions,
      topups,
      pendingCount: pendingTopups.length,
      pendingTotal,
      success: req.query.success || null,
      error: req.query.error || null
    });
  } catch (err) {
    console.error('[AGENT] Get wallet page error:', err.message);
    return res.status(500).render('pages/404', { message: 'Failed to load agent wallet.' });
  }
};

const submitTopupRequest = async (req, res) => {
  try {
    const userId = req.session.user.id;
    if (!req.file) {
      return res.redirect('/agent/wallet?error=Please+upload+your+transfer+receipt+(JPG,+PNG,+WebP,+or+PDF,+max+2MB)');
    }

    const proofUrl = await uploadFile(req.file, 'topup-proofs');
    const wallet = await agentModel.getOrCreateAgentWallet(userId);

    await agentModel.createTopupRequest({
      userId,
      walletId: wallet.id,
      amount: null,
      bankName: null,
      accountHolder: null,
      transferReference: null,
      proofUrl
    });

    return res.redirect('/agent/wallet?tab=topups&success=Top-up+receipt+submitted+for+accounting+verification');
  } catch (err) {
    console.error('[AGENT] Submit top-up error:', err.message);
    return res.redirect(`/agent/wallet?error=${encodeURIComponent(err.message || 'Failed to submit top-up request')}`);
  }
};

module.exports = {
  getWalletPage,
  submitTopupRequest
};