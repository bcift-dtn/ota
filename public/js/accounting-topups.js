const rejectModal = document.getElementById('rejectTopupModal');
const rejectForm = document.getElementById('rejectTopupForm');
const rejectAgent = document.getElementById('rejectTopupAgent');
const rejectNotes = document.getElementById('rejectTopupNotes');
const closeRejectBtn = document.getElementById('closeRejectTopupModal');

document.querySelectorAll('.open-reject-topup').forEach((btn) => {
  btn.addEventListener('click', () => {
    rejectForm.action = `/accounting/topups/${btn.dataset.id}/reject`;
    rejectAgent.textContent = btn.dataset.agent;
    rejectNotes.value = '';
    rejectModal.classList.remove('hidden');
    rejectNotes.focus();
  });
});

closeRejectBtn?.addEventListener('click', () => rejectModal.classList.add('hidden'));
rejectModal?.addEventListener('click', (e) => {
  if (e.target === rejectModal) rejectModal.classList.add('hidden');
});