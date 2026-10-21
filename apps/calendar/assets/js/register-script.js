// ============================================
// BUCA REGISTER MODAL
// ============================================
// Handles registration modal UI, validation,
// and API call to /api/auth/register.
// ============================================

const REGISTER = (() => {
  const registerModal = document.getElementById('registerModal');
  const closeRegisterBtn = document.getElementById('closeRegisterModal');
  const cancelRegisterBtn = document.getElementById('cancelRegister');
  const submitRegisterBtn = document.getElementById('submitRegister');

  const inviteCodeInput = document.getElementById('regInviteCode');
  const usernameInput = document.getElementById('regUsername');
  const displayNameInput = document.getElementById('regDisplayName');
  const passwordInput = document.getElementById('regPassword');
  const confirmPasswordInput = document.getElementById('regConfirmPassword');
  const errorEl = document.getElementById('registerError');
  const successEl = document.getElementById('registerSuccess');

  // --- Open ---

  function open() {
    clearForm();
    registerModal.classList.remove('hidden');
  }

  // --- Close ---

  function close() {
    registerModal.classList.add('hidden');
    clearForm();
  }

  // --- Clear form ---

  function clearForm() {
    if (inviteCodeInput) inviteCodeInput.value = '';
    if (usernameInput) usernameInput.value = '';
    if (displayNameInput) displayNameInput.value = '';
    if (passwordInput) passwordInput.value = '';
    if (confirmPasswordInput) confirmPasswordInput.value = '';
    if (errorEl) errorEl.classList.add('hidden');
    if (successEl) successEl.classList.add('hidden');
    if (submitRegisterBtn) {
      submitRegisterBtn.disabled = false;
      submitRegisterBtn.textContent = 'Register';
    }
  }

  // --- Validate ---

  function validate() {
    const inviteCode = inviteCodeInput.value.trim();
    const username = usernameInput.value.trim();
    const displayName = displayNameInput.value.trim();
    const password = passwordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    if (!inviteCode) {
      showError('Invite code is required');
      return null;
    }
    if (!username) {
      showError('Username is required');
      return null;
    }
    if (username.length < 3) {
      showError('Username must be at least 3 characters');
      return null;
    }
    if (!displayName) {
      showError('Display name is required');
      return null;
    }
    if (!password) {
      showError('Password is required');
      return null;
    }
    if (password.length < 4) {
      showError('Password must be at least 4 characters');
      return null;
    }
    if (password !== confirmPassword) {
      showError('Passwords do not match');
      return null;
    }

    return { inviteCode, username, displayName, password };
  }

  // --- Show error ---

  function showError(message) {
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.classList.remove('hidden');
    }
    if (successEl) {
      successEl.classList.add('hidden');
    }
  }

  // --- Show success ---

  function showSuccess(message) {
    if (successEl) {
      successEl.textContent = message;
      successEl.classList.remove('hidden');
    }
    if (errorEl) {
      errorEl.classList.add('hidden');
    }
  }

  // --- Show loading ---

  function setLoading(loading) {
    if (!submitRegisterBtn) return;
    submitRegisterBtn.disabled = loading;
    submitRegisterBtn.textContent = loading ? 'Registering...' : 'Register';
  }

  // --- Submit registration ---

  async function handleRegister() {
    const fields = validate();
    if (!fields) return;

    setLoading(true);

    try {
      const body = {
        inviteCode: fields.inviteCode,
        username: fields.username,
        password: fields.password,
        displayName: fields.displayName,
      };

      await API.post('/auth/register', body);

      showSuccess('Registration successful! You can now log in.');
      setLoading(false);

      // Close register modal after 2 seconds and open login modal
      setTimeout(() => {
        close();
        const loginModal = document.getElementById('loginModal');
        if (loginModal) {
          loginModal.classList.remove('hidden');
        }
      }, 2000);
    } catch (err) {
      const message = err.message || 'Registration failed';
      showError(message);
      setLoading(false);
    }
  }

  // --- Init event listeners ---

  function init() {
    // Close buttons
    if (closeRegisterBtn) {
      closeRegisterBtn.addEventListener('click', close);
    }
    if (cancelRegisterBtn) {
      cancelRegisterBtn.addEventListener('click', close);
    }

    // Submit
    if (submitRegisterBtn) {
      submitRegisterBtn.addEventListener('click', handleRegister);
    }

    // "Register here" link in login modal
    const openRegisterBtn = document.getElementById('openRegisterBtn');
    if (openRegisterBtn) {
      openRegisterBtn.addEventListener('click', () => {
        // Close login modal
        const loginModal = document.getElementById('loginModal');
        if (loginModal) {
          loginModal.classList.add('hidden');
        }
        // Open register modal
        open();
      });
    }

    // Close on overlay click
    if (registerModal) {
      registerModal.addEventListener('click', (e) => {
        if (e.target === registerModal) close();
      });
    }

    // Close on Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && registerModal && !registerModal.classList.contains('hidden')) {
        close();
      }
    });
  }

  // Auto-init on DOMContentLoaded
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { open, close };
})();

window.REGISTER = REGISTER;

if (window.APP_CONFIG?.DEBUG) {
  console.log('🔧 Register service loaded');
}