(() => {
  const container = document.querySelector('.support-inbox-container');
  if (!container) return;

  const filter = container.dataset.filter || 'open';
  const ticketListEl = document.getElementById('ticketListEl');
  const openBadge = document.getElementById('openTicketsBadge');
  const emptyState = document.getElementById('ticketEmptyState');
  const activeView = document.getElementById('ticketActiveView');
  const customerNameEl = document.getElementById('activeCustomerName');
  const customerEmailEl = document.getElementById('activeCustomerEmail');
  const acceptBtn = document.getElementById('acceptTicketBtn');
  const resolveBtn = document.getElementById('resolveTicketBtn');
  const messagesEl = document.getElementById('adminChatMessages');
  const replyForm = document.getElementById('adminReplyForm');
  const replyInput = document.getElementById('adminReplyInput');

  const socket = io();
  let activeConvId = null;

  const scrollToBottom = () => {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  };

  const appendMessage = (msg) => {
    const div = document.createElement('div');
    if (msg.sender_type === 'system') {
      div.className = 'admin-chat-system';
      div.textContent = msg.message;
    } else {
      div.className = `admin-chat-bubble bubble-${msg.sender_type}`;
      if (msg.sender_type === 'bot') {
        const label = document.createElement('span');
        label.className = 'admin-chat-bot-label';
        label.textContent = 'FAQ Bot';
        div.appendChild(label);
      }
      const p = document.createElement('span');
      p.textContent = msg.message;
      div.appendChild(p);
    }
    messagesEl.appendChild(div);
    scrollToBottom();
  };

  const updateHeaderButtons = (conv) => {
    acceptBtn.classList.toggle('hidden', conv.status !== 'queued');
    resolveBtn.classList.toggle('hidden', conv.status === 'resolved');
    replyForm.classList.toggle('hidden', conv.status !== 'active');
  };

  const openTicket = (convId) => {
    activeConvId = Number(convId);
    document.querySelectorAll('.support-ticket-item').forEach((el) => {
      el.classList.toggle('selected', Number(el.dataset.id) === activeConvId);
    });

    socket.emit('admin:join_ticket', { conversationId: activeConvId }, (res) => {
      if (res?.error) return;
      const conv = res.conversation;
      emptyState.classList.add('hidden');
      activeView.classList.remove('hidden');

      customerNameEl.textContent = conv.user_name || conv.guest_name || `Guest #${conv.id}`;
      customerEmailEl.textContent = conv.user_email || conv.guest_email || 'Guest Visitor';
      updateHeaderButtons(conv);

      messagesEl.innerHTML = '';
      (res.messages || []).forEach(appendMessage);
      if (conv.status === 'active') replyInput.focus();
    });
  };

  const bindTicketClicks = () => {
    document.querySelectorAll('.support-ticket-item').forEach((btn) => {
      btn.addEventListener('click', () => openTicket(btn.dataset.id));
    });
  };

  const refreshTicketList = async () => {
    try {
      const res = await fetch(`/admin/support/tickets?filter=${encodeURIComponent(filter)}`);
      if (!res.ok) return;
      const tickets = await res.json();

      openBadge.textContent = `${tickets.length} ${filter === 'resolved' ? 'Resolved' : 'Open'}`;
      ticketListEl.innerHTML = '';

      if (tickets.length === 0) {
        const p = document.createElement('p');
        p.className = 'support-list-empty';
        p.textContent = `No ${filter} tickets.`;
        ticketListEl.appendChild(p);
        return;
      }

      tickets.forEach((t) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `support-ticket-item${Number(t.id) === activeConvId ? ' selected' : ''}`;
        btn.dataset.id = t.id;

        const top = document.createElement('div');
        top.className = 'support-ticket-top';

        const nameSpan = document.createElement('span');
        nameSpan.className = 'support-ticket-name';
        nameSpan.textContent = t.customer_name;
        if (t.is_agent) {
          const tag = document.createElement('span');
          tag.className = 'support-role-tag';
          tag.textContent = 'Agent';
          nameSpan.appendChild(tag);
        }

        const statusTag = document.createElement('span');
        statusTag.className = `support-status-tag tag-${t.status}`;
        statusTag.textContent = t.status;

        top.appendChild(nameSpan);
        top.appendChild(statusTag);

        const preview = document.createElement('div');
        preview.className = 'support-ticket-preview';

        const previewText = document.createElement('span');
        previewText.textContent = t.last_message || 'Started support chat';
        preview.appendChild(previewText);

        if (t.unread_count > 0 && Number(t.id) !== activeConvId) {
          const badge = document.createElement('span');
          badge.className = 'support-unread-badge';
          badge.textContent = t.unread_count;
          preview.appendChild(badge);
        }

        btn.appendChild(top);
        btn.appendChild(preview);
        ticketListEl.appendChild(btn);
      });

      bindTicketClicks();
    } catch (err) {
      console.error('Refresh tickets error:', err);
    }
  };

  acceptBtn?.addEventListener('click', () => {
    if (!activeConvId) return;
    socket.emit('admin:accept_ticket', { conversationId: activeConvId }, (res) => {
      if (res?.ok) {
        updateHeaderButtons(res.conversation);
        replyInput.focus();
      }
    });
  });

  resolveBtn?.addEventListener('click', () => {
    if (!activeConvId) return;
    socket.emit('admin:resolve_ticket', { conversationId: activeConvId }, (res) => {
      if (res?.ok) {
        updateHeaderButtons({ status: 'resolved' });
      }
    });
  });

  replyForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = replyInput.value.trim();
    if (!text || !activeConvId) return;
    replyInput.value = '';
    socket.emit('admin:send_message', { conversationId: activeConvId, message: text });
  });

  socket.on('support:new_message', (msg) => {
    if (Number(msg.conversation_id) === activeConvId) {
      appendMessage(msg);
    }
  });

  socket.on('support:ticket_accepted', ({ conversation, systemMessage }) => {
    if (Number(conversation.id) === activeConvId) {
      updateHeaderButtons(conversation);
      if (systemMessage) appendMessage(systemMessage);
    }
  });

  socket.on('support:ticket_resolved', ({ conversation, systemMessage }) => {
    if (Number(conversation.id) === activeConvId) {
      updateHeaderButtons(conversation);
      if (systemMessage) appendMessage(systemMessage);
    }
  });

  socket.on('admin:tickets_updated', refreshTicketList);

  bindTicketClicks();
})();