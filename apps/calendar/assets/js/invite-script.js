// ============================================
// BUCA INVITE MANAGEMENT (Admin only)
// ============================================
// Handles invite generation, listing, and revocation.
// Only accessible when currentUser.role === "admin".
// ============================================

const INVITE = (() => {
  const inviteModal = document.getElementById('inviteModal');
  const closeInviteModal = document.getElementById('closeInviteModal');
  const cancelInviteModal = document.getElementById('cancelInviteModal');
  const genInviteBtn = document.getElementById('genInviteBtn');
  const copyInviteBtn = document.getElementById('copyInviteBtn');
  const expiresInDays = document.getElementById('inviteExpiresDays');
  const inviteResult = document.getElementById('inviteResult');
  const inviteCodeDisplay = document.getElementById('inviteCodeDisplay');
  const inviteLoading = document.getElementById('inviteLoading');
  const inviteError = document.getElementById('inviteError');
  const inviteListBody = document.getElementById('inviteListBody');
  const inviteTableSection = document.getElementById('inviteTableSection');
  const refreshInviteListBtn = document.getElementById('refreshInviteListBtn');

  // --- Open ---

  function open() {
    clearForm();
    inviteModal.classList.remove('hidden');
    loadInvites();
  }

  // --- Close ---

  function close() {
    inviteModal.classList.add('hidden');
    clearForm();
  }

  // --- Clear ---

  function clearForm() {
    if (expiresInDays) expiresInDays.value = '7';
    if (inviteResult) inviteResult.classList.add('hidden');
    if (inviteCodeDisplay) inviteCodeDisplay.textContent = '';
    if (inviteError) inviteError.classList.add('hidden');
    if (inviteLoading) inviteLoading.classList.add('hidden');
    if (genInviteBtn) {
      genInviteBtn.disabled = false;
      genInviteBtn.textContent = 'Generate Invite';
    }
  }

  // --- Status helpers ---

  function getInviteStatus(invite) {
    if (!invite.isActive && invite.usedBy) return 'Used';
    if (!invite.isActive && !invite.usedBy) return 'Revoked';
    if (new Date(invite.expiresAt) < new Date()) return 'Expired';
    return 'Active';
  }

  function getStatusClass(status) {
    switch (status) {
      case 'Active': return 'invite-status-active';
      case 'Used': return 'invite-status-used';
      case 'Revoked': return 'invite-status-revoked';
      case 'Expired': return 'invite-status-expired';
      default: return '';
    }
  }

  // --- Show error ---

  function showError(message) {
    if (inviteError) {
      inviteError.textContent = message;
      inviteError.classList.remove('hidden');
    }
  }

  // --- Generate invite ---

  async function handleGenerate() {
    const days = parseInt(expiresInDays.value, 10);
    if (!days || days < 1 || days > 365) {
      showError('Please enter valid days (1-365)');
      return;
    }

    genInviteBtn.disabled = true;
    genInviteBtn.textContent = 'Generating...';
    inviteResult.classList.add('hidden');
    inviteError.classList.add('hidden');
    inviteLoading.classList.remove('hidden');
    inviteCodeDisplay.textContent = '';

    try {
      const data = await API.post('/invites', { expiresInDays: days });

      // Display the plain invite code
      inviteCodeDisplay.textContent = data.code;
      inviteResult.classList.remove('hidden');
      inviteLoading.classList.add('hidden');
      genInviteBtn.disabled = false;
      genInviteBtn.textContent = 'Generate Invite';

      // Refresh the invite list
      await loadInvites();
    } catch (err) {
      const message = err.message || 'Failed to generate invite';
      showError(message);
      inviteLoading.classList.add('hidden');
      genInviteBtn.disabled = false;
      genInviteBtn.textContent = 'Generate Invite';
    }
  }

  // --- Copy invite code ---

  function handleCopy() {
    const code = inviteCodeDisplay.textContent;
    if (!code) return;

    navigator.clipboard.writeText(code).then(() => {
      const originalText = copyInviteBtn.textContent;
      copyInviteBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyInviteBtn.textContent = originalText;
      }, 2000);
    }).catch(() => {
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = code;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      const originalText = copyInviteBtn.textContent;
      copyInviteBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyInviteBtn.textContent = originalText;
      }, 2000);
    });
  }

  // --- Load invites ---

  async function loadInvites() {
    if (!inviteListBody || !inviteTableSection) return;

    try {
      inviteTableSection.classList.remove('hidden');
      inviteListBody.innerHTML = '<tr><td colspan="5" class="invite-loading">Loading invites...</td></tr>';

      const response = await API.get('/invites');
      const invites = response.data;

      if (!invites || invites.length === 0) {
        inviteListBody.innerHTML = '<tr><td colspan="5" class="invite-empty">No invites found. Generate one above.</td></tr>';
        return;
      }

      let html = '';
      invites.forEach(inv => {
        const status = getInviteStatus(inv);
        const statusClass = getStatusClass(status);
        const createdDate = new Date(inv.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const expiresDate = new Date(inv.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const usedBy = inv.usedBy || '-';
        const canRevoke = status === 'Active';

        html += `<tr class="invite-row">
          <td>${createdDate}</td>
          <td>${expiresDate}</td>
          <td><span class="invite-status-badge ${statusClass}">${status}</span></td>
          <td>${usedBy}</td>
          <td>${canRevoke ? `<button class="invite-revoke-btn" data-id="${inv.id}">Revoke</button>` : '-'}</td>
        </tr>`;
      });

      inviteListBody.innerHTML = html;

      // Attach revoke handlers
      inviteListBody.querySelectorAll('.invite-revoke-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.id;
          handleRevoke(id, btn);
        });
      });
    } catch (err) {
      const message = err.message || 'Failed to load invites';
      inviteListBody.innerHTML = `<tr><td colspan="5" class="invite-empty">Error: ${message}</td></tr>`;
    }
  }

  // --- Revoke invite ---

  async function handleRevoke(inviteId, btnElement) {
    if (!confirm('Are you sure you want to revoke this invitation code? This action cannot be undone.')) {
      return;
    }

    btnElement.disabled = true;
    btnElement.textContent = 'Revoking...';

    try {
      await API.post(`/invites/${inviteId}/revoke`, {});
      btnElement.textContent = 'Revoked';
      btnElement.classList.add('invite-revoked-btn');
      // Refresh the list
      setTimeout(() => loadInvites(), 500);
    } catch (err) {
      const message = err.message || 'Failed to revoke invite';
      alert('Error: ' + message);
      btnElement.disabled = false;
      btnElement.textContent = 'Revoke';
    }
  }

  // --- Init ---

  function init() {
    // Close buttons
    if (closeInviteModal) {
      closeInviteModal.addEventListener('click', close);
    }
    if (cancelInviteModal) {
      cancelInviteModal.addEventListener('click', close);
    }

    // Generate button
    if (genInviteBtn) {
      genInviteBtn.addEventListener('click', handleGenerate);
    }

    // Copy button
    if (copyInviteBtn) {
      copyInviteBtn.addEventListener('click', handleCopy);
    }

    // Refresh button
    if (refreshInviteListBtn) {
      refreshInviteListBtn.addEventListener('click', loadInvites);
    }

    // "Manage Invites" button in settings modal
    const openInviteManageBtn = document.getElementById('openInviteManageBtn');
    if (openInviteManageBtn) {
      openInviteManageBtn.addEventListener('click', () => {
        // Close settings modal
        const settingsModal = document.getElementById('settingsModal');
        if (settingsModal) {
          settingsModal.classList.add('hidden');
        }
        // Open invite modal
        open();
      });
    }

    // Close on overlay click
    if (inviteModal) {
      inviteModal.addEventListener('click', (e) => {
        if (e.target === inviteModal) close();
      });
    }

    // Close on Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && inviteModal && !inviteModal.classList.contains('hidden')) {
        close();
      }
    });

    console.log('🔧 Invite management loaded');
  }

  // Auto-init
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { open, close };
})();

window.INVITE = INVITE;