(function initPasswordReset() {
  const forgotModal = document.getElementById('forgotPasswordModal');
  const resetModal = document.getElementById('resetPasswordModal');
  const forgotForm = document.getElementById('forgotPasswordForm');
  const resetForm = document.getElementById('resetPasswordForm');
  const isRecovery = new URLSearchParams(window.location.search).get('reset') === '1';

  function show(modal) {
    if (modal) modal.classList.remove('hidden');
  }

  function hide(modal) {
    if (modal) modal.classList.add('hidden');
  }

  document.getElementById('forgotPasswordBtn')?.addEventListener('click', () => {
    hide(document.getElementById('loginModal'));
    show(forgotModal);
  });
  document.getElementById('closeForgotPasswordModal')?.addEventListener('click', () => hide(forgotModal));
  document.getElementById('closeResetPasswordModal')?.addEventListener('click', () => hide(resetModal));

  forgotForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = forgotForm.querySelector('button[type="submit"]');
    const message = document.getElementById('forgotPasswordMessage');
    button.disabled = true;
    message.textContent = '';
    try {
      await AUTH.requestPasswordReset(document.getElementById('forgotPasswordEmail').value.trim());
      message.textContent = 'If the account exists, a password reset email has been sent.';
      forgotForm.reset();
    } catch (error) {
      message.textContent = error.message || 'Unable to request password reset.';
    } finally {
      button.disabled = false;
    }
  });

  resetForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = resetForm.querySelector('button[type="submit"]');
    const message = document.getElementById('resetPasswordMessage');
    const password = document.getElementById('resetPassword').value;
    const confirmation = document.getElementById('resetPasswordConfirmation').value;
    if (password !== confirmation) {
      message.textContent = 'Passwords do not match.';
      return;
    }
    button.disabled = true;
    message.textContent = '';
    try {
      await AUTH.resetPassword(password);
      message.textContent = 'Password reset successfully. You can now log in.';
      resetForm.reset();
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (error) {
      message.textContent = error.message || 'Unable to reset password.';
    } finally {
      button.disabled = false;
    }
  });

  window.supabaseClient.auth.getSession().then(({ data }) => {
    if (isRecovery && data.session) show(resetModal);
  });
})();
