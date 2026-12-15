// The Node app serves both pages and API on the same host and port.
// Opening an HTML file directly still uses the default local backend.
const API_BASE = location.protocol === 'file:' ? 'http://localhost:3000' : location.origin;

// -------------------------------------------------------------
//  Small token helpers so every page saves/reads the login token
//  the same way. The token proves who you are to the backend.
// -------------------------------------------------------------

// Save a token after login (role = 'user' | 'admin' | 'delivery')
function saveToken(role, token) {
  localStorage.setItem(role + "Token", token);
}

// Read a saved token
function getToken(role) {
  return localStorage.getItem(role + "Token") || "";
}

// Remove a token on logout
function clearToken(role) {
  localStorage.removeItem(role + "Token");
}

// Build the headers needed for a protected request.
// Example: fetch(url, { headers: authHeaders('admin') })
function authHeaders(role) {
  return {
    "Content-Type": "application/json",
    Authorization: "Bearer " + getToken(role),
  };
}
