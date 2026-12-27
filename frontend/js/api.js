const BACKEND_URL = 'https://college-complaint-api-q3lo.onrender.com'; // Change this to your Render URL after deploying
const API_BASE = `${BACKEND_URL}/api`;

function getToken() {
  return localStorage.getItem('token');
}

function getUser() {
  const user = localStorage.getItem('user');
  return user ? JSON.parse(user) : null;
}

function requireAuth(expectedRole) {
  const token = getToken();
  const user = getUser();

  if (!token || !user) {
    window.location.href = 'index.html';
    return null;
  }

  if (expectedRole && user.role !== expectedRole) {
    window.location.href = user.role === 'admin' ? 'admin.html' : 'dashboard.html';
    return null;
  }

  const userNameEl = document.getElementById('navUserName');
  if (userNameEl) {
    userNameEl.textContent = `Hello, ${user.name}`;
  }

  return user;
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = 'logout.html';
}

function formatStatusClass(status) {
  return `badge-${status.replace(/\s+/g, '')}`;
}

function formatDate(dateString) {
  const d = new Date(dateString);
  return d.toLocaleDateString('en-GB'); // DD/MM/YYYY
}
