const pool = require('../config/db');

const getAgentProfileByUserId = async (userId) => {
  const { rows } = await pool.query(
    `SELECT * FROM ota.agent_profiles WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
};

const getActiveAgents = async (search = '') => {
  const params = [];
  let searchClause = '';

  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    searchClause = `AND (u.full_name ILIKE $1 OR u.email ILIKE $1 OR ap.company_name ILIKE $1)`;
  }

  const { rows } = await pool.query(
    `SELECT
       u.id AS user_id,
       u.full_name,
       u.email,
       u.phone,
       ap.company_name,
       ap.company_address,
       ap.business_doc_url,
       COALESCE(ap.reviewed_at, ap.created_at, u.updated_at) AS joined_at,
       COALESCE(aw.balance, 0) AS wallet_balance
     FROM ota.users u
     LEFT JOIN LATERAL (
       SELECT company_name, company_address, business_doc_url, reviewed_at, created_at
       FROM ota.agent_profiles
       WHERE user_id = u.id AND status = 'approved'
       ORDER BY created_at DESC
       LIMIT 1
     ) ap ON true
     LEFT JOIN ota.agent_wallets aw ON aw.user_id = u.id
     WHERE u.is_agent = true
     ${searchClause}
     ORDER BY joined_at DESC`,
    params
  );
  return rows;
};

const promoteUserToAgentByEmail = async ({ email, companyName, companyAddress, businessDocUrl, adminId }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Find registered user by email
    const userRes = await client.query(
      `SELECT id, is_agent FROM ota.users WHERE LOWER(email) = LOWER($1)`,
      [email]
    );

    if (userRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return { error: 'No registered user found with that email.' };
    }

    const user = userRes.rows[0];
    if (user.is_agent) {
      await client.query('ROLLBACK');
      return { error: 'This user is already an active agent.' };
    }

    // 2. Insert approved agent profile record
    await client.query(
      `INSERT INTO ota.agent_profiles
         (user_id, company_name, company_address, business_doc_url, status, reviewed_by, reviewed_at)
       VALUES ($1, $2, $3, $4, 'approved', $5, NOW())`,
      [user.id, companyName, companyAddress, businessDocUrl || null, adminId]
    );

    // 3. Grant agent role on users table
    await client.query(
      `UPDATE ota.users SET is_agent = true, updated_at = NOW() WHERE id = $1`,
      [user.id]
    );

    // 4. Initialize agent wallet (balance = 0 if new)
    await client.query(
      `INSERT INTO ota.agent_wallets (user_id, balance)
       VALUES ($1, 0)
       ON CONFLICT (user_id) DO NOTHING`,
      [user.id]
    );

    await client.query('COMMIT');
    return { success: true, userId: user.id };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const revokeAgentRole = async (userId) => {
  const { rows } = await pool.query(
    `UPDATE ota.users
     SET is_agent = false, updated_at = NOW()
     WHERE id = $1 AND is_agent = true
     RETURNING id`,
    [userId]
  );
  return rows[0] || null;
};

const searchNonAgentUsers = async (query) => {
  const { rows } = await pool.query(
    `SELECT id, full_name, email, phone
     FROM ota.users
     WHERE is_agent = false
       AND (full_name ILIKE $1 OR email ILIKE $1)
     ORDER BY full_name ASC
     LIMIT 8`,
    [`%${query.trim()}%`]
  );
  return rows;
};

const getOrCreateAgentWallet = async (userId) => {
  await pool.query(
    `INSERT INTO ota.agent_wallets (user_id, balance)
     VALUES ($1, 0)
     ON CONFLICT (user_id) DO NOTHING`,
    [userId]
  );
  const { rows } = await pool.query(
    `SELECT * FROM ota.agent_wallets WHERE user_id = $1`,
    [userId]
  );
  return rows[0];
};

const getWalletTransactions = async (walletId) => {
  const { rows } = await pool.query(
    `SELECT * FROM ota.agent_wallet_transactions
     WHERE wallet_id = $1
     ORDER BY created_at DESC
     LIMIT 50`,
    [walletId]
  );
  return rows;
};

const getAgentTopupRequests = async (userId) => {
  const { rows } = await pool.query(
    `SELECT * FROM ota.agent_wallet_topups
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 30`,
    [userId]
  );
  return rows;
};

const createTopupRequest = async ({ userId, walletId, amount, bankName, accountHolder, transferReference, proofUrl }) => {
  const { rows } = await pool.query(
    `INSERT INTO ota.agent_wallet_topups
       (user_id, wallet_id, amount, bank_name, account_holder, transfer_reference, proof_url, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
     RETURNING *`,
    [userId, walletId, amount, bankName, accountHolder, transferReference || null, proofUrl || null]
  );
  return rows[0];
};

const getTopupRequestsForAccounting = async (tab = 'pending') => {
  const statusCondition = tab === 'history'
    ? `t.status IN ('approved', 'rejected')`
    : `t.status = 'pending'`;

  const orderBy = tab === 'history'
    ? `ORDER BY t.reviewed_at DESC NULLS LAST, t.created_at DESC`
    : `ORDER BY t.created_at ASC`;

  const { rows } = await pool.query(
    `SELECT t.*, u.full_name, u.email, ap.company_name
     FROM ota.agent_wallet_topups t
     JOIN ota.users u ON u.id = t.user_id
     LEFT JOIN LATERAL (
       SELECT company_name FROM ota.agent_profiles
       WHERE user_id = t.user_id AND status = 'approved'
       ORDER BY created_at DESC LIMIT 1
     ) ap ON true
     WHERE ${statusCondition}
     ${orderBy}
     LIMIT 100`
  );
  return rows;
};

const approveTopupRequest = async (topupId, reviewerId, verifiedAmount) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Idempotency guard: only approve if still pending
    const { rows } = await client.query(
      `UPDATE ota.agent_wallet_topups
       SET status = 'approved', amount = $3, reviewed_by = $2, reviewed_at = NOW()
       WHERE id = $1 AND status = 'pending'
       RETURNING *`,
      [topupId, reviewerId, verifiedAmount]
    );

    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const topup = rows[0];

    await client.query(
      `UPDATE ota.agent_wallets
       SET balance = balance + $1, updated_at = NOW()
       WHERE id = $2`,
      [verifiedAmount, topup.wallet_id]
    );

    const desc = `Bank Transfer Top-Up #${topup.id}`;
    await client.query(
      `INSERT INTO ota.agent_wallet_transactions (wallet_id, type, amount, description)
       VALUES ($1, 'topup', $2, $3)`,
      [topup.wallet_id, verifiedAmount, desc]
    );

    await client.query('COMMIT');
    return topup;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const rejectTopupRequest = async (topupId, reviewerId, notes) => {
  const { rows } = await pool.query(
    `UPDATE ota.agent_wallet_topups
     SET status = 'rejected', reviewed_by = $2, reviewed_at = NOW(), notes = $3
     WHERE id = $1 AND status = 'pending'
     RETURNING *`,
    [topupId, reviewerId, notes || null]
  );
  return rows[0] || null;
};

const payOrderWithAgentWallet = async ({ userId, orderId, amount, description }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const walletRes = await client.query(
      `SELECT id, balance FROM ota.agent_wallets WHERE user_id = $1 FOR UPDATE`,
      [userId]
    );

    if (walletRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return { error: 'Agent wallet not found.' };
    }

    const wallet = walletRes.rows[0];
    if (Number(wallet.balance) < Number(amount)) {
      await client.query('ROLLBACK');
      return { error: 'Insufficient wallet balance.' };
    }

    await client.query(
      `UPDATE ota.agent_wallets
       SET balance = balance - $1, updated_at = NOW()
       WHERE id = $2`,
      [amount, wallet.id]
    );

    await client.query(
      `INSERT INTO ota.agent_wallet_transactions (wallet_id, type, amount, description, order_id)
       VALUES ($1, 'payment', $2, $3, $4)`,
      [wallet.id, amount, description, orderId]
    );

    await client.query(
      `UPDATE ota.orders
       SET status = 'paid',
           payment_method = 'agent_wallet',
           payment_status = 'paid',
           paid_at = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [orderId]
    );

    await client.query('COMMIT');
    return { success: true };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

module.exports = {
  getAgentProfileByUserId,
  getActiveAgents,
  promoteUserToAgentByEmail,
  revokeAgentRole,
  searchNonAgentUsers,
  getOrCreateAgentWallet,
  getWalletTransactions,
  getAgentTopupRequests,
  createTopupRequest,
  getTopupRequestsForAccounting,
  approveTopupRequest,
  rejectTopupRequest,
  payOrderWithAgentWallet 
};