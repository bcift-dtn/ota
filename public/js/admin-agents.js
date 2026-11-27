const promoteModal = document.getElementById('promoteModal');
const openPromoteBtn = document.getElementById('openPromoteModal');
const closePromoteBtn = document.getElementById('closePromoteModal');
const agentEmailInput = document.getElementById('agentEmail');

openPromoteBtn?.addEventListener('click', () => {
  promoteModal.classList.remove('hidden');
  agentEmailInput?.focus();
});

closePromoteBtn?.addEventListener('click', () => {
  promoteModal.classList.add('hidden');
});

promoteModal?.addEventListener('click', (e) => {
  if (e.target === promoteModal) {
    promoteModal.classList.add('hidden');
  }
});