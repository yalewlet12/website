// frontend/login.js
// Sends credentials as JSON to /api/admin/login, then redirects to /admin.

(function () {
  const form = document.getElementById('login-form');
  const errorEl = document.getElementById('login-error');
  const btn = document.getElementById('login-btn');

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.hidden = false;
  }

  function clearError() {
    errorEl.textContent = '';
    errorEl.hidden = true;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    if (!username || !password) {
      showError('Please enter both username and password.');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Signing in…';

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',           // critical: send/receive cookie
        body: JSON.stringify({ username, password })
      });

      if (res.ok) {
        // Redirect to the dashboard.
        window.location.href = '/admin';
        return;
      }

      let msg = 'Invalid username or password.';
      try {
        const data = await res.json();
        if (data && data.error) msg = data.error;
      } catch (_) { /* ignore parse error */ }
      showError(msg);
    } catch (err) {
      showError('Network error. Is the server running?');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign In';
    }
  });
})();