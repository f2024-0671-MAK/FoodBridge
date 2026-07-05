// =============================================================
//  config.js  —  One place that decides the backend API address
// -------------------------------------------------------------
//  WHY this file exists:
//  Earlier the address "http://localhost:3000" was hard-coded inside
//  many pages. That breaks the moment you host the site online.
//  Now every page reads API_BASE from here. To go live, you change
//  ONLY this one file — not every page.
//
//  HOW it works:
//  - If the site is opened on your laptop (localhost / 127.0.0.1),
//    it talks to your local Node server on port 3000.
//  - Otherwise (a real hosted website), it talks to LIVE_API below.
// =============================================================

// 👉 When you deploy the backend (Render/Railway), paste its URL here:
const LIVE_API = "https://your-backend-name.onrender.com";

// Detect where the page is currently running.
// Treat localhost, 127.0.0.1, AND opening the file directly (file://, where
// hostname is empty) as "local" — so double-clicking the HTML still works.
const isLocal =
  location.hostname === "localhost" ||
  location.hostname === "127.0.0.1" ||
  location.hostname === "" ||
  location.protocol === "file:";

// This is the value every page uses. (No "/api" here — pages add it.)
const API_BASE = isLocal ? "http://localhost:3000" : LIVE_API;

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
