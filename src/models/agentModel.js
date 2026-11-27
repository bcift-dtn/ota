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

module.exports = {
  getAgentProfileByUserId,
  getActiveAgents,
  promoteUserToAgentByEmail,
  revokeAgentRole,
  searchNonAgentUsers
};