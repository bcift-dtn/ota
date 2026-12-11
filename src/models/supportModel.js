const pool = require('../config/db');

const createConversation = async ({ userId, guestName, guestEmail, guestToken, botHistory = [] }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `INSERT INTO ota.support_conversations (user_id, guest_name, guest_email, guest_token, status)
       VALUES ($1, $2, $3, $4, 'queued')
       RETURNING *`,
      [userId || null, guestName || null, guestEmail || null, guestToken || null]
    );
    const conv = rows[0];

    // Save clicked FAQ bot history so Support has full context
    for (const item of botHistory.slice(-20)) {
      if (!item?.message || !['customer', 'bot'].includes(item.senderType)) continue;
      await client.query(
        `INSERT INTO ota.support_messages (conversation_id, sender_type, sender_id, message, is_read)
         VALUES ($1, $2, $3, $4, true)`,
        [conv.id, item.senderType, item.senderType === 'customer' ? (userId || null) : null, String(item.message).slice(0, 1000)]
      );
    }

    await client.query('COMMIT');
    return conv;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const getActiveConversationForCustomer = async ({ userId, guestToken }) => {
  if (userId) {
    const { rows } = await pool.query(
      `SELECT * FROM ota.support_conversations
       WHERE user_id = $1 AND status IN ('queued', 'active')
       ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    return rows[0] || null;
  }
  if (guestToken) {
    const { rows } = await pool.query(
      `SELECT * FROM ota.support_conversations
       WHERE guest_token = $1 AND status IN ('queued', 'active')
       ORDER BY created_at DESC LIMIT 1`,
      [guestToken]
    );
    return rows[0] || null;
  }
  return null;
};

const getConversationById = async (conversationId) => {
  const { rows } = await pool.query(
    `SELECT sc.*,
            u.full_name AS user_name,
            u.email AS user_email,
            u.is_agent AS user_is_agent
     FROM ota.support_conversations sc
     LEFT JOIN ota.users u ON u.id = sc.user_id
     WHERE sc.id = $1`,
    [conversationId]
  );
  return rows[0] || null;
};

const getQueuePosition = async (conversationId) => {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS position
     FROM ota.support_conversations c1
     JOIN ota.support_conversations c2 ON c2.id = $1
     WHERE c1.status = 'queued'
       AND c2.status = 'queued'
       AND c1.created_at <= c2.created_at`,
    [conversationId]
  );
  return rows[0]?.position || 0;
};

const getMessagesByConversationId = async (conversationId) => {
  const { rows } = await pool.query(
    `SELECT * FROM ota.support_messages
     WHERE conversation_id = $1
     ORDER BY created_at ASC, id ASC`,
    [conversationId]
  );
  return rows;
};

const addMessage = async ({ conversationId, senderType, senderId, message }) => {
  const { rows } = await pool.query(
    `INSERT INTO ota.support_messages (conversation_id, sender_type, sender_id, message)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [conversationId, senderType, senderId || null, message]
  );
  await pool.query(
    `UPDATE ota.support_conversations SET last_message_at = NOW() WHERE id = $1`,
    [conversationId]
  );
  return rows[0];
};

const getTicketsForAdmin = async (filter = 'open') => {
  const statusClause = filter === 'resolved'
    ? `sc.status = 'resolved'`
    : `sc.status IN ('queued', 'active')`;

  const { rows } = await pool.query(
    `SELECT sc.*,
            COALESCE(u.full_name, sc.guest_name, 'Guest #' || sc.id) AS customer_name,
            COALESCE(u.email, sc.guest_email, 'Guest Visitor') AS customer_email,
            COALESCE(u.is_agent, false) AS is_agent,
            (SELECT message FROM ota.support_messages
             WHERE conversation_id = sc.id
             ORDER BY created_at DESC, id DESC LIMIT 1) AS last_message,
            (SELECT COUNT(*)::int FROM ota.support_messages
             WHERE conversation_id = sc.id AND sender_type = 'customer' AND is_read = false) AS unread_count
     FROM ota.support_conversations sc
     LEFT JOIN ota.users u ON u.id = sc.user_id
     WHERE ${statusClause}
     ORDER BY
       CASE sc.status WHEN 'queued' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
       sc.last_message_at DESC
     LIMIT 100`
  );
  return rows;
};

const acceptTicket = async (conversationId, adminId) => {
  const { rows } = await pool.query(
    `UPDATE ota.support_conversations
     SET status = 'active', assigned_to = $2
     WHERE id = $1 AND status = 'queued'
     RETURNING *`,
    [conversationId, adminId]
  );
  return rows[0] || null;
};

const resolveTicket = async (conversationId) => {
  const { rows } = await pool.query(
    `UPDATE ota.support_conversations
     SET status = 'resolved', resolved_at = NOW()
     WHERE id = $1 AND status IN ('queued', 'active')
     RETURNING *`,
    [conversationId]
  );
  return rows[0] || null;
};

const markCustomerMessagesRead = async (conversationId) => {
  await pool.query(
    `UPDATE ota.support_messages
     SET is_read = true
     WHERE conversation_id = $1 AND sender_type = 'customer' AND is_read = false`,
    [conversationId]
  );
};

module.exports = {
  createConversation,
  getActiveConversationForCustomer,
  getConversationById,
  getQueuePosition,
  getMessagesByConversationId,
  addMessage,
  getTicketsForAdmin,
  acceptTicket,
  resolveTicket,
  markCustomerMessagesRead,
};