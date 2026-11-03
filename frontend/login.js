
// frontend/login.js
// Handles admin login and redirects to the dashboard.

(function () {
  const form = document.getElementById('login-form');
  const errorEl = document.getElementById('login-error');
  const btn = document.getElementById('login-btn');

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function clearError() {
    errorEl.textContent = '';
    errorEl.hidden = true;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearError();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    if (!username || !password) {
      showError('Please enter both username and password.');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Signing in...';

    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include',
        body: JSON.stringify({
          username,
          password
        })
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        window.location.href = '/admin';
        return;
      }

      showError(data.error || 'Invalid username or password.');

    } catch (error) {
      showError('Network error. Please make sure the server is running.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign In';
    }
  });
})();
