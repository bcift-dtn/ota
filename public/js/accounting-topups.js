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

const approveModal = document.getElementById('approveTopupModal');
const approveForm = document.getElementById('approveTopupForm');
const approveAgent = document.getElementById('approveTopupAgent');
const approveAmountInput = document.getElementById('approveTopupAmountInput');
const closeApproveBtn = document.getElementById('closeApproveTopupModal');

document.querySelectorAll('.open-approve-topup').forEach((btn) => {
  btn.addEventListener('click', () => {
    approveForm.action = `/accounting/topups/${btn.dataset.id}/approve`;
    approveAgent.textContent = btn.dataset.agent;
    approveAmountInput.value = '';
    approveModal.classList.remove('hidden');
    approveAmountInput.focus();
  });
});

approveAmountInput?.addEventListener('input', () => {
  const digits = approveAmountInput.value.replace(/[^\d]/g, '');
  approveAmountInput.value = digits ? Number(digits).toLocaleString('id-ID') : '';
});

closeApproveBtn?.addEventListener('click', () => approveModal.classList.add('hidden'));
approveModal?.addEventListener('click', (e) => {
  if (e.target === approveModal) approveModal.classList.add('hidden');
});