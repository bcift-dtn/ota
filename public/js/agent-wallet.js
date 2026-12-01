const topupModal = document.getElementById('topupModal');
const openTopupBtn = document.getElementById('openTopupModal');
const closeTopupBtn = document.getElementById('closeTopupModal');
const copyBankAcctBtn = document.getElementById('copyBankAcctBtn');
const companyBankAcct = document.getElementById('companyBankAcct');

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