(() => {
  const root = document.getElementById('supportWidgetRoot');
  if (!root) return;

  // Hide widget on Admin & Accounting internal pages
  const path = window.location.pathname;
  if (path.startsWith('/admin') || path.startsWith('/accounting')) {
    root.classList.add('hidden');
    return;
  }

  const FAQS = [
    {
      q: 'How to Book & Confirm',
      a: 'Select your service, fill in visitor details matching your valid ID/passport, and complete payment. Your booking is confirmed once payment succeeds and your voucher/ticket is issued.'
    },
    {
      q: 'Payment Methods & Security',
      a: 'We support Credit/Debit Cards. Payments are securely held in escrow until your travel service is fulfilled.'
    },
    {
      q: 'Cancellation & No-Show Policy',
      a: 'Cancellation rules depend on the package (check the Refundable/Cancellable badge before booking). Approved paid cancellations may incur a cancellation fee, and No-Shows are non-refundable.'
    },
    {
      q: 'Refund Process & Timeline',
      a: 'Submit a cancellation request from My Orders. Once reviewed by Admin and processed by Accounting, refunds are returned via bank transfer. Arrival time depends on your bank.'
    },
    {
      q: 'Rescheduling a Booking',
      a: 'For reschedulable packages, submit a reschedule request directly from My Orders. Changes are subject to availability and the service provider\'s policy.'
    },
    {
      q: 'How to Redeem My Voucher',
      a: 'Download your voucher PDF from My Orders. For Car Rental & Activities, hand your Secret Code (SC-...) to the provider upon arrival. For Ferry, show your Booking Code at the terminal counter.'
    },
    {
      q: 'Become a B2B Travel Agent',
      a: 'Interested in special B2B agent rates and a prepaid Agent Wallet? Reach out to our team via the Contact Us page.'
    }
  ];

  const isLoggedIn = root.dataset.loggedIn === 'true';
  const launcherBtn = document.getElementById('supportLauncherBtn');
  const chatBox = document.getElementById('supportChatBox');
  const closeBtn = document.getElementById('supportCloseBtn');
  const headerTitle = document.getElementById('supportHeaderTitle');
  const headerStatus = document.getElementById('supportHeaderStatus');
  const queueBanner = document.getElementById('supportQueueBanner');
  const messagesEl = document.getElementById('supportMessages');
  const guestForm = document.getElementById('supportGuestForm');
  const guestNameInput = document.getElementById('supportGuestName');
  const guestEmailInput = document.getElementById('supportGuestEmail');
  const guestCancelBtn = document.getElementById('supportGuestCancel');
  const botFooter = document.getElementById('supportBotFooter');
  const startLiveBtn = document.getElementById('supportStartLiveBtn');
  const inputForm = document.getElementById('supportInputForm');
  const msgInput = document.getElementById('supportMessageInput');
  const resolvedFooter = document.getElementById('supportResolvedFooter');
  const restartBtn = document.getElementById('supportRestartBtn');

  let socket = null;
  let mode = 'bot'; // 'bot' | 'live' | 'resolved'
  let botHistory = [];
  let initialized = false;

  const scrollToBottom = () => {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  };

  const appendBubble = (senderType, text) => {
    const div = document.createElement('div');
    if (senderType === 'system') {
      div.className = 'support-system-msg';
      div.textContent = text;
    } else {
      div.className = `support-msg support-msg-${senderType}`;
      div.textContent = text;
    }
    messagesEl.appendChild(div);
    scrollToBottom();
  };

  const renderFaqButtons = (showAll = false) => {
    // Remove any older FAQ menu so the chat stays tidy
    messagesEl.querySelectorAll('.support-faq-list, .support-ask-again-btn').forEach((el) => el.remove());

    const wrap = document.createElement('div');
    wrap.className = 'support-faq-list';

    const itemsToShow = showAll ? FAQS : FAQS.slice(0, 2);

    itemsToShow.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'support-faq-btn';
      btn.textContent = item.q;
      btn.addEventListener('click', () => {
        if (mode !== 'bot') return;
        wrap.remove(); // hide old menu once clicked
        appendBubble('customer', item.q);
        botHistory.push({ senderType: 'customer', message: item.q });

        setTimeout(() => {
          appendBubble('bot', item.a);
          botHistory.push({ senderType: 'bot', message: item.a });

          // Compact button right below the answer so user never has to scroll up
          const againBtn = document.createElement('button');
          againBtn.type = 'button';
          againBtn.className = 'support-ask-again-btn';
          againBtn.textContent = '+ Ask another question';
          againBtn.addEventListener('click', () => {
            againBtn.remove();
            renderFaqButtons(false);
          });
          messagesEl.appendChild(againBtn);
          scrollToBottom();
        }, 180);
      });
      wrap.appendChild(btn);
    });

    if (!showAll && FAQS.length > 2) {
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'support-faq-btn support-faq-more';
      moreBtn.textContent = `Show more topics (${FAQS.length - 2})`;
      moreBtn.addEventListener('click', () => renderFaqButtons(true));
      wrap.appendChild(moreBtn);
    }

    messagesEl.appendChild(wrap);
    scrollToBottom();
  };

  const initBotView = () => {
    mode = 'bot';
    botHistory = [];
    headerTitle.textContent = 'Megaterra Bot Chat';
    headerStatus.textContent = 'Online';
    queueBanner.classList.add('hidden');
    guestForm.classList.add('hidden');
    inputForm.classList.add('hidden');
    resolvedFooter.classList.add('hidden');
    botFooter.classList.remove('hidden');

    messagesEl.innerHTML = '';
    const welcome = 'Hi! Welcome to MEGATERRA. Choose a topic below or chat with our support team.';
    appendBubble('bot', welcome);
    renderFaqButtons();
  };

  const setLiveUI = (conv, queuePosition) => {
    mode = conv.status === 'resolved' ? 'resolved' : 'live';
    headerTitle.textContent = 'Live Support';
    headerStatus.textContent = conv.status === 'active' ? 'Connected' : conv.status === 'queued' ? 'In Queue' : 'Resolved';
    guestForm.classList.add('hidden');
    botFooter.classList.add('hidden');

    if (conv.status === 'queued') {
      queueBanner.textContent = `Directing you to Live Support... Queue position: #${queuePosition || 1}. You can type your message while waiting.`;
      queueBanner.classList.remove('hidden');
      inputForm.classList.remove('hidden');
      resolvedFooter.classList.add('hidden');
    } else if (conv.status === 'active') {
      queueBanner.classList.add('hidden');
      inputForm.classList.remove('hidden');
      resolvedFooter.classList.add('hidden');
    } else {
      queueBanner.classList.add('hidden');
      inputForm.classList.add('hidden');
      resolvedFooter.classList.remove('hidden');
    }
  };

  const ensureSocket = () => {
    if (socket) return socket;
    socket = io();

    socket.on('support:new_message', (msg) => {
      appendBubble(msg.sender_type, msg.message);
    });

    socket.on('support:queue_update', ({ position }) => {
      if (mode === 'live' && !queueBanner.classList.contains('hidden')) {
        queueBanner.textContent = `Directing you to Live Support... Queue position: #${position}. You can type your message while waiting.`;
      }
    });

    socket.on('support:ticket_accepted', ({ conversation, systemMessage }) => {
      setLiveUI(conversation, 0);
      if (systemMessage) appendBubble('system', systemMessage.message);
    });

    socket.on('support:ticket_resolved', ({ conversation, systemMessage }) => {
      setLiveUI(conversation, 0);
      if (systemMessage) appendBubble('system', systemMessage.message);
    });

    return socket;
  };

  const connectToLiveSupport = (guestName, guestEmail) => {
    const s = ensureSocket();
    const guestToken = localStorage.getItem('mt_support_guest_token') || null;

    s.emit('customer:start_support', { guestName, guestEmail, guestToken, botHistory }, (res) => {
      if (res?.error) {
        appendBubble('system', res.error);
        return;
      }
      if (res.guestToken) {
        localStorage.setItem('mt_support_guest_token', res.guestToken);
      }

      messagesEl.innerHTML = '';
      (res.messages || []).forEach((m) => appendBubble(m.sender_type, m.message));
      appendBubble('system', 'Connected to Support Queue.');
      setLiveUI(res.conversation, res.queuePosition);
      msgInput?.focus();
    });
  };

  // Open chatbox (transition from pill -> box)
  launcherBtn?.addEventListener('click', () => {
    launcherBtn.classList.add('hidden');
    chatBox.classList.remove('hidden');

    if (!initialized) {
      initialized = true;
      const guestToken = localStorage.getItem('mt_support_guest_token');
      if (isLoggedIn || guestToken) {
        const s = ensureSocket();
        s.emit('customer:resume', { guestToken }, (res) => {
          if (res?.active) {
            messagesEl.innerHTML = '';
            (res.messages || []).forEach((m) => appendBubble(m.sender_type, m.message));
            setLiveUI(res.conversation, res.queuePosition);
          } else {
            initBotView();
          }
        });
      } else {
        initBotView();
      }
    }
  });

  // Close chatbox (transition back to pill)
  closeBtn?.addEventListener('click', () => {
    chatBox.classList.add('closing');
    setTimeout(() => {
      chatBox.classList.add('hidden');
      chatBox.classList.remove('closing');
      launcherBtn.classList.remove('hidden');
    }, 180);
  });

  startLiveBtn?.addEventListener('click', () => {
    if (isLoggedIn || localStorage.getItem('mt_support_guest_token')) {
      connectToLiveSupport(null, null);
    } else {
      botFooter.classList.add('hidden');
      guestForm.classList.remove('hidden');
      guestNameInput?.focus();
    }
  });

  guestCancelBtn?.addEventListener('click', () => {
    guestForm.classList.add('hidden');
    botFooter.classList.remove('hidden');
  });

  guestForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    connectToLiveSupport(guestNameInput.value.trim(), guestEmailInput.value.trim());
  });

  inputForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = msgInput.value.trim();
    if (!text || !socket) return;
    msgInput.value = '';
    socket.emit('customer:send_message', { message: text }, (res) => {
      if (res?.error) appendBubble('system', res.error);
    });
  });

  restartBtn?.addEventListener('click', () => {
    localStorage.removeItem('mt_support_guest_token');
    initBotView();
  });
})();