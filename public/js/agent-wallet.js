const topupModal = document.getElementById('topupModal');
const openTopupBtn = document.getElementById('openTopupModal');
const closeTopupBtn = document.getElementById('closeTopupModal');
const copyBankAcctBtn = document.getElementById('copyBankAcctBtn');
const companyBankAcct = document.getElementById('companyBankAcct');
const topupAmountInput = document.getElementById('topupAmount');
const topupProofInput = document.getElementById('topupProof');

openTopupBtn?.addEventListener('click', () => {
  topupModal.classList.remove('hidden');
});

closeTopupBtn?.addEventListener('click', () => {
  topupModal.classList.add('hidden');
});

topupModal?.addEventListener('click', (e) => {
  if (e.target === topupModal) topupModal.classList.add('hidden');
});

copyBankAcctBtn?.addEventListener('click', async () => {
  const acct = companyBankAcct?.textContent?.trim();
  if (!acct) return;
  try {
    await navigator.clipboard.writeText(acct);
    copyBankAcctBtn.textContent = 'Copied!';
    setTimeout(() => { copyBankAcctBtn.textContent = 'Copy'; }, 1800);
  } catch (err) {
    console.error('Copy failed:', err);
  }
});

topupAmountInput?.addEventListener('input', () => {
  const digits = topupAmountInput.value.replace(/[^\d]/g, '');
  topupAmountInput.value = digits ? Number(digits).toLocaleString('id-ID') : '';
});

// Client-side 2MB file size check before uploading
topupProofInput?.addEventListener('change', () => {
  const file = topupProofInput.files?.[0];
  if (file && file.size > 2 * 1024 * 1024) {
    alert('File is too large. Maximum allowed size is 2MB.');
    topupProofInput.value = '';
  }
});