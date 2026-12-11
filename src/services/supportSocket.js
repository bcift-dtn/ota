const crypto = require('crypto');
const supportModel = require('../models/supportModel');

const initSupportSocket = (io, sessionMiddleware) => {
  // Share Express session with Socket.io so we know user.id & isAdmin securely
  io.engine.use(sessionMiddleware);

  const broadcastQueuePositions = async () => {
    const queued = await supportModel.getTicketsForAdmin('open');
    let pos = 0;
    for (const ticket of queued) {
      if (ticket.status === 'queued') {
        pos += 1;
        io.to(`conv:${ticket.id}`).emit('support:queue_update', { position: pos });
      }
    }
  };

  io.on('connection', (socket) => {
    const sessionUser = socket.request?.session?.user || null;
    const isAdmin = Boolean(sessionUser?.isAdmin);
    let msgTimestamps = [];

    const isRateLimited = () => {
      const now = Date.now();
      msgTimestamps = msgTimestamps.filter((t) => now - t < 10000);
      if (msgTimestamps.length >= 10) return true;
      msgTimestamps.push(now);
      return false;
    };

    // Admin joins the global support inbox room
    if (isAdmin) {
      socket.join('admins:support');
    }

    // Customer resumes existing open/queued ticket if they refresh the page
    socket.on('customer:resume', async ({ guestToken } = {}, cb) => {
      try {
        const conv = await supportModel.getActiveConversationForCustomer({
          userId: sessionUser?.id || null,
          guestToken: guestToken || null,
        });
        if (!conv) return cb?.({ active: false });

        socket.join(`conv:${conv.id}`);
        socket.data.conversationId = conv.id;
        socket.data.guestToken = conv.guest_token;

        const messages = await supportModel.getMessagesByConversationId(conv.id);
        const queuePosition = conv.status === 'queued'
          ? await supportModel.getQueuePosition(conv.id)
          : 0;

        return cb?.({ active: true, conversation: conv, messages, queuePosition });
      } catch (err) {
        console.error('[SUPPORT] resume error:', err.message);
        return cb?.({ active: false });
      }
    });

    // Customer clicks "Chat with Support"
    socket.on('customer:start_support', async ({ guestName, guestEmail, guestToken, botHistory } = {}, cb) => {
      try {
        let conv = await supportModel.getActiveConversationForCustomer({
          userId: sessionUser?.id || null,
          guestToken: guestToken || null,
        });

        let token = guestToken || null;
        if (!conv) {
          if (!sessionUser) {
            if (!guestName?.trim() || !guestEmail?.trim()) {
              return cb?.({ error: 'Please enter your name and email to connect with Support.' });
            }
            token = token || crypto.randomBytes(16).toString('hex');
          }

          conv = await supportModel.createConversation({
            userId: sessionUser?.id || null,
            guestName: sessionUser ? null : guestName.trim(),
            guestEmail: sessionUser ? null : guestEmail.trim(),
            guestToken: sessionUser ? null : token,
            botHistory: Array.isArray(botHistory) ? botHistory : [],
          });
        }

        socket.join(`conv:${conv.id}`);
        socket.data.conversationId = conv.id;
        socket.data.guestToken = conv.guest_token;

        const messages = await supportModel.getMessagesByConversationId(conv.id);
        const queuePosition = conv.status === 'queued'
          ? await supportModel.getQueuePosition(conv.id)
          : 0;

        io.to('admins:support').emit('admin:tickets_updated');
        return cb?.({ conversation: conv, guestToken: conv.guest_token, messages, queuePosition });
      } catch (err) {
        console.error('[SUPPORT] start_support error:', err.message);
        return cb?.({ error: 'Unable to connect to support right now.' });
      }
    });

    // Customer sends a live message
    socket.on('customer:send_message', async ({ message } = {}, cb) => {
      try {
        const convId = socket.data.conversationId;
        const cleanText = String(message || '').trim().slice(0, 1000);
        if (!convId || !cleanText) return cb?.({ error: 'Empty message.' });
        if (isRateLimited()) return cb?.({ error: 'You are sending messages too fast.' });

        const conv = await supportModel.getConversationById(convId);
        if (!conv || conv.status === 'resolved') {
          return cb?.({ error: 'This ticket has been resolved.' });
        }

        const saved = await supportModel.addMessage({
          conversationId: convId,
          senderType: 'customer',
          senderId: sessionUser?.id || null,
          message: cleanText,
        });

        io.to(`conv:${convId}`).emit('support:new_message', saved);
        io.to('admins:support').emit('admin:tickets_updated');
        return cb?.({ ok: true });
      } catch (err) {
        console.error('[SUPPORT] customer send error:', err.message);
        return cb?.({ error: 'Failed to send message.' });
      }
    });

    // Admin opens a ticket room
    socket.on('admin:join_ticket', async ({ conversationId } = {}, cb) => {
      if (!isAdmin) return cb?.({ error: 'Unauthorized' });
      try {
        const conv = await supportModel.getConversationById(conversationId);
        if (!conv) return cb?.({ error: 'Ticket not found' });

        // Leave previous ticket room if any
        if (socket.data.adminConvId) {
          socket.leave(`conv:${socket.data.adminConvId}`);
        }
        socket.join(`conv:${conv.id}`);
        socket.data.adminConvId = conv.id;

        await supportModel.markCustomerMessagesRead(conv.id);
        const messages = await supportModel.getMessagesByConversationId(conv.id);
        io.to('admins:support').emit('admin:tickets_updated');
        return cb?.({ conversation: conv, messages });
      } catch (err) {
        console.error('[SUPPORT] admin join error:', err.message);
        return cb?.({ error: 'Failed to load ticket.' });
      }
    });

    // Admin accepts a queued ticket
    socket.on('admin:accept_ticket', async ({ conversationId } = {}, cb) => {
      if (!isAdmin) return cb?.({ error: 'Unauthorized' });
      try {
        const updated = await supportModel.acceptTicket(conversationId, sessionUser.id);
        if (!updated) return cb?.({ error: 'Ticket already accepted or resolved.' });

        const sysMsg = await supportModel.addMessage({
          conversationId,
          senderType: 'system',
          senderId: sessionUser.id,
          message: 'Support has joined the chat.',
        });

        io.to(`conv:${conversationId}`).emit('support:ticket_accepted', { conversation: updated, systemMessage: sysMsg });
        io.to('admins:support').emit('admin:tickets_updated');
        await broadcastQueuePositions();
        return cb?.({ ok: true, conversation: updated });
      } catch (err) {
        console.error('[SUPPORT] accept error:', err.message);
        return cb?.({ error: 'Failed to accept ticket.' });
      }
    });

    // Admin sends a reply
    socket.on('admin:send_message', async ({ conversationId, message } = {}, cb) => {
      if (!isAdmin) return cb?.({ error: 'Unauthorized' });
      try {
        const cleanText = String(message || '').trim().slice(0, 1000);
        if (!conversationId || !cleanText) return cb?.({ error: 'Empty message.' });

        const saved = await supportModel.addMessage({
          conversationId,
          senderType: 'admin',
          senderId: sessionUser.id,
          message: cleanText,
        });

        io.to(`conv:${conversationId}`).emit('support:new_message', saved);
        io.to('admins:support').emit('admin:tickets_updated');
        return cb?.({ ok: true });
      } catch (err) {
        console.error('[SUPPORT] admin send error:', err.message);
        return cb?.({ error: 'Failed to send reply.' });
      }
    });

    // Admin marks ticket resolved
    socket.on('admin:resolve_ticket', async ({ conversationId } = {}, cb) => {
      if (!isAdmin) return cb?.({ error: 'Unauthorized' });
      try {
        const updated = await supportModel.resolveTicket(conversationId);
        if (!updated) return cb?.({ error: 'Ticket already resolved.' });

        const sysMsg = await supportModel.addMessage({
          conversationId,
          senderType: 'system',
          senderId: sessionUser.id,
          message: 'This support ticket has been resolved. Thank you for contacting MEGATERRA!',
        });

        io.to(`conv:${conversationId}`).emit('support:ticket_resolved', { conversation: updated, systemMessage: sysMsg });
        io.to('admins:support').emit('admin:tickets_updated');
        await broadcastQueuePositions();
        return cb?.({ ok: true });
      } catch (err) {
        console.error('[SUPPORT] resolve error:', err.message);
        return cb?.({ error: 'Failed to resolve ticket.' });
      }
    });
  });
};

module.exports = { initSupportSocket };
