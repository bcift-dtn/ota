const promoteModal = document.getElementById('promoteModal');
const openPromoteBtn = document.getElementById('openPromoteModal');
const closePromoteBtn = document.getElementById('closePromoteModal');
const userSearchInput = document.getElementById('userSearchInput');
const userSearchResults = document.getElementById('userSearchResults');
const agentEmailInput = document.getElementById('agentEmail');
const agentCompanyInput = document.getElementById('agentCompany');

let searchTimer = null;

openPromoteBtn?.addEventListener('click', () => {
  promoteModal.classList.remove('hidden');
  if (userSearchInput) userSearchInput.value = '';
  userSearchResults?.classList.add('hidden');
  userSearchInput?.focus();
});

closePromoteBtn?.addEventListener('click', () => {
  promoteModal.classList.add('hidden');
});

promoteModal?.addEventListener('click', (e) => {
  if (e.target === promoteModal) {
    promoteModal.classList.add('hidden');
  }
});

userSearchInput?.addEventListener('input', () => {
  const q = userSearchInput.value.trim();
  clearTimeout(searchTimer);

  if (q.length < 2) {
    userSearchResults.innerHTML = '';
    userSearchResults.classList.add('hidden');
    return;
  }

  // Debounce 250ms so we don't hit the DB on every keystroke
  searchTimer = setTimeout(async () => {
    try {
      const res = await fetch(`/admin/agents/search-users?q=${encodeURIComponent(q)}`);
      if (!res.ok) return;
      const users = await res.json();

      userSearchResults.innerHTML = '';

      if (users.length === 0) {
        const emptyLi = document.createElement('li');
        emptyLi.className = 'user-search-empty';
        emptyLi.textContent = 'No matching non-agent users found';
        userSearchResults.appendChild(emptyLi);
      } else {
        users.forEach((u) => {
          const li = document.createElement('li');
          li.className = 'user-search-item';

          const nameSpan = document.createElement('span');
          nameSpan.className = 'user-search-name';
          nameSpan.textContent = u.full_name || 'Unnamed User';

          const emailSpan = document.createElement('span');
          emailSpan.className = 'user-search-email';
          emailSpan.textContent = u.email;

          li.appendChild(nameSpan);
          li.appendChild(emailSpan);

          li.addEventListener('click', () => {
            agentEmailInput.value = u.email;
            userSearchInput.value = `${u.full_name} (${u.email})`;
            userSearchResults.classList.add('hidden');
            agentCompanyInput?.focus();
          });

          userSearchResults.appendChild(li);
        });
      }

      userSearchResults.classList.remove('hidden');
    } catch (err) {
      console.error('User search error:', err);
    }
  }, 250);
});