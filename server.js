// =============================================================
//  CRUMBS TO CARE — Food Bridge  |  Secure Backend (server.js)
// -------------------------------------------------------------
//  WHY this file exists:
//  It is the "brain" of the website. The browser (frontend) talks
//  to this server over the internet. This server checks who you are,
//  validates your data, and saves/reads it from the MySQL database.
//
//  SECURITY basics used here (important for real NGO use):
//   1. Passwords are hashed with bcrypt (never stored as plain text).
//   2. Admin & delivery actions need a JWT "token" (a login pass).
//   3. Login is rate-limited so hackers can't guess passwords fast.
//   4. helmet adds safe HTTP headers. CORS is restricted.
//   5. Secrets (passwords, keys) live in the .env file, NOT in code.
// =============================================================

require('dotenv').config();               // Load secrets from .env into process.env
const express = require('express');       // Web server framework
const mysql = require('mysql2');          // Talks to the MySQL database
const cors = require('cors');             // Controls which websites may call this API
const bcrypt = require('bcryptjs');       // Hashes passwords safely
const jwt = require('jsonwebtoken');      // Creates & checks login tokens
const helmet = require('helmet');         // Adds security headers
const rateLimit = require('express-rate-limit'); // Blocks too-many-requests attacks

const app = express();
const revision = process.env.APP_REVISION || 'development';
let requests = 0;
let serverErrors = 0;
app.use((req, res, next) => {
  requests++;
  res.on('finish', () => { if (res.statusCode >= 500) serverErrors++; });
  next();
});

// ---- SAFETY MIDDLEWARE ----
app.use(helmet({ contentSecurityPolicy: false }));                        // Secure headers on every response
app.use(express.json({ limit: '100kb' })); // Read JSON body, cap size to stop huge payloads

// CORS: only allow the website addresses listed in .env (comma separated).
// Example in .env:  ALLOWED_ORIGINS=http://localhost:5500,https://your-site.com
const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
app.use(cors({
  origin: function (origin, cb) {
    // Allow tools like Postman (no origin) and any address in the allow-list.
    if (!origin || allowed.length === 0 || allowed.includes(origin)) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  }
}));

// Serve the website (all .html/.css/.js) straight from this server.
// WHY: one command runs the WHOLE app (backend + frontend), and deploying
// is a single service. Open http://localhost:3000 and everything just works.
// Only publish the web assets. Deployment tools and SQL stay outside the site.
const staticFiles = express.static(__dirname);
app.use((req, res, next) => {
  if (req.path === '/' || /^\/[\w-]+\.html$/.test(req.path)) return staticFiles(req, res, next);
  next();
});
for (const dir of ['images', 'js', 'location']) {
  app.use('/' + dir, express.static(require('path').join(__dirname, dir)));
}

// Simple health check — hosts like Render ping this to see if we're alive.
app.get('/api/health', (req, res) => {
  res.json({ success: true, status: 'ok', service: 'Crumbs to Care API', revision });
});

app.get('/metrics', (req, res) => {
  res.type('text/plain').send([
    '# TYPE foodbridge_http_requests_total counter',
    'foodbridge_http_requests_total ' + requests,
    '# TYPE foodbridge_http_5xx_total counter',
    'foodbridge_http_5xx_total ' + serverErrors,
    '# TYPE foodbridge_uptime_seconds gauge',
    'foodbridge_uptime_seconds ' + Math.floor(process.uptime()), ''
  ].join('\n'));
});

// ---- SECRET CHECK ----
// A JWT secret is REQUIRED. Without it, tokens are not safe, so we stop.
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('❌ JWT_SECRET missing in .env — add a long random value and restart.');
  process.exit(1);
}

// ---- DATABASE CONNECTION ----
const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  connectionLimit: 5,
  connectTimeout: 4000,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'fooddonate'
});
// Readiness also checks the delivery migration, unlike the liveness probe.
app.get('/api/ready', (req, res) => {
  db.query('SELECT u.id, d.agent_id, d.taken_by, a.id, m.id FROM users u, donations d, delivery_agents a, contact_messages m LIMIT 0', err => {
    res.status(err ? 503 : 200).set('Cache-Control', 'no-store')
      .json({ success: !err, revision, database: err ? 'unavailable' : 'ready' });
  });
});

// =============================================================
//  HELPERS
// =============================================================

// Make a login token that expires in 8 hours. `payload` says who the user is.
function makeToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '8h' });
}

// Middleware factory: checks the token AND that the role matches.
// Usage:  app.get('/api/admin/...', requireAuth('admin'), handler)
function requireAuth(role) {
  return function (req, res, next) {
    const header = req.headers['authorization'] || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ success: false, message: 'Login required.' });
    try {
      const decoded = jwt.verify(token, JWT_SECRET);   // Throws if fake/expired
      if (role && decoded.role !== role)
        return res.status(403).json({ success: false, message: 'Not allowed.' });
      req.user = decoded;                               // Remember who is calling
      next();                                           // Allow the request through
    } catch (e) {
      return res.status(401).json({ success: false, message: 'Session expired. Please log in again.' });
    }
  };
}

// Simple validators (keep bad/huge input out of the database)
const isEmail = v => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 100;
const nonEmpty = (v, max = 200) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

// Rate limit for login routes: max 8 tries per 15 minutes per IP.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  message: { success: false, message: 'Too many attempts. Try again in 15 minutes.' }
});

// =============================================================
//  USER ROUTES
// =============================================================

// Sign up a new user
app.post('/api/signup', async (req, res) => {
  const { name, email, password } = req.body;
  if (!nonEmpty(name, 100) || !isEmail(email) || !nonEmpty(password, 100) || password.length < 6)
    return res.json({ success: false, message: 'Enter a valid name, email and password (min 6 chars).' });

  const hashedPassword = await bcrypt.hash(password, 10);
  const sql = 'INSERT INTO users (name, email, password) VALUES (?, ?, ?)';
  db.query(sql, [name.trim(), email.toLowerCase(), hashedPassword], (err) => {
    if (err) return res.json({ success: false, message: 'Email already exists.' });
    res.json({ success: true, message: 'Account created! Please log in.' });
  });
});

// User login → returns a token the browser will send with future requests
app.post('/api/login', loginLimiter, (req, res) => {
  const { email, password } = req.body;
  if (!isEmail(email) || !nonEmpty(password, 100))
    return res.json({ success: false, message: 'Enter a valid email and password.' });

  db.query('SELECT * FROM users WHERE email = ?', [email.toLowerCase()], async (err, results) => {
    if (err || results.length === 0)
      return res.json({ success: false, message: 'Invalid email or password.' }); // Vague on purpose
    const user = results[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.json({ success: false, message: 'Invalid email or password.' });
    const token = makeToken({ id: user.id, role: 'user' });
    res.json({ success: true, token, userId: user.id, name: user.name });
  });
});

// =============================================================
//  DONATION ROUTES
// =============================================================

// Submit a donation (open to guests too — anyone can donate food)
app.post('/api/donate', (req, res) => {
  const { user_id, food_name, food_type, meal_type, category, quantity, donor_name, phone, district, pickup_address } = req.body;
  if (!nonEmpty(food_name, 100) || !nonEmpty(quantity, 50) || !nonEmpty(pickup_address, 500))
    return res.json({ success: false, message: 'Food name, quantity and pickup address are required.' });

  const sql = 'INSERT INTO donations (user_id, food_name, food_type, meal_type, category, quantity, donor_name, phone, district, pickup_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
  db.query(sql, [user_id || null, food_name, food_type || food_name, meal_type || 'veg', category || '', quantity, donor_name || '', phone || '', district || '', pickup_address], (err, result) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, donationId: result.insertId, message: 'Donation submitted!' });
  });
});

// A LOGGED-IN user's own donations. Now protected: needs a user token,
// and the token's id must match the requested userId (no peeking at others).
app.get('/api/donations/user/:userId', requireAuth('user'), (req, res) => {
  if (String(req.user.id) !== String(req.params.userId))
    return res.status(403).json({ success: false, message: 'Not allowed.' });
  db.query('SELECT * FROM donations WHERE user_id = ? ORDER BY created_at DESC', [req.params.userId], (err, results) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, donations: results });
  });
});

// Guest tracking by name/phone. Kept OPEN on purpose so guests (no login)
// can check a donation they made. It only returns food/area/status fields,
// never passwords. Requires at least 3 characters to avoid mass scraping.
app.get('/api/donations/search', (req, res) => {
  const q = (req.query.q || '').trim();
  if (q.length < 3) return res.json({ success: true, donations: [] });
  const like = '%' + q + '%';
  const sql = 'SELECT id, food_name, quantity, district, pickup_address, status, created_at FROM donations WHERE donor_name LIKE ? OR phone LIKE ? ORDER BY created_at DESC LIMIT 50';
  db.query(sql, [like, like], (err, results) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, donations: results });
  });
});

// Check ONE donation's status by its ID (used for tracking; no private list exposed).
app.get('/api/donation/:id', (req, res) => {
  db.query('SELECT id, food_name, quantity, district, status, created_at FROM donations WHERE id = ?', [req.params.id], (err, results) => {
    if (err || results.length === 0)
      return res.json({ success: false, message: 'Donation not found.' });
    res.json({ success: true, donation: results[0] });
  });
});

// =============================================================
//  ADMIN ROUTES  (all protected — need an admin token)
// =============================================================

// Admin login. Credentials come from .env, NOT from the code.
app.post('/api/admin/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body;
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase();
  const adminHash = process.env.ADMIN_PASSWORD_HASH; // bcrypt hash of the admin password

  if (!adminEmail || !adminHash)
    return res.json({ success: false, message: 'Admin not configured. See .env setup.' });
  if (!isEmail(email) || !nonEmpty(password, 100))
    return res.json({ success: false, message: 'Enter a valid email and password.' });

  const emailOk = email.toLowerCase() === adminEmail;
  const passOk = await bcrypt.compare(password, adminHash);
  if (emailOk && passOk) {
    const token = makeToken({ role: 'admin', email: adminEmail });
    return res.json({ success: true, token, message: 'Admin logged in.' });
  }
  res.json({ success: false, message: 'Invalid admin credentials.' });
});

// Get ALL donations (admin only)
app.get('/api/admin/donations', requireAuth('admin'), (req, res) => {
  const sql = `
    SELECT d.*, u.email AS donor_email
    FROM donations d
    LEFT JOIN users u ON d.user_id = u.id
    ORDER BY d.created_at DESC`;
  db.query(sql, (err, results) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, donations: results });
  });
});

// The full set of valid statuses used across the whole app.
const ALL_STATUS = ['Pending', 'Accepted', 'Picked Up', 'Delivered', 'Cancelled'];

// Update a donation's status (admin only) — status must be from the safe list.
app.put('/api/admin/donation/:id', requireAuth('admin'), (req, res) => {
  const { status } = req.body;
  if (!ALL_STATUS.includes(status))
    return res.json({ success: false, message: 'Invalid status value.' });
  db.query('UPDATE donations SET status = ? WHERE id = ?', [status, req.params.id], (err) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, message: 'Status updated!' });
  });
});

// Delete a donation (admin only)
app.delete('/api/admin/donation/:id', requireAuth('admin'), (req, res) => {
  db.query('DELETE FROM donations WHERE id = ?', [req.params.id], (err) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, message: 'Donation deleted.' });
  });
});

// List all registered users (admin only) — no passwords sent.
app.get('/api/admin/users', requireAuth('admin'), (req, res) => {
  db.query('SELECT id, name, email, created_at FROM users ORDER BY created_at DESC', (err, results) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, users: results });
  });
});

// List all delivery agents (admin only) — no passwords sent.
app.get('/api/admin/agents', requireAuth('admin'), (req, res) => {
  db.query('SELECT id, name, email, phone, created_at FROM delivery_agents ORDER BY created_at DESC', (err, results) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, agents: results });
  });
});

// =============================================================
//  DELIVERY ROUTES
// =============================================================

// Delivery agent signup
app.post('/api/delivery/signup', async (req, res) => {
  const { name, email, password, phone } = req.body;
  if (!nonEmpty(name, 100) || !isEmail(email) || !nonEmpty(password, 100) || password.length < 6)
    return res.json({ success: false, message: 'Enter valid details (password min 6 chars).' });
  const hashedPassword = await bcrypt.hash(password, 10);
  const sql = 'INSERT INTO delivery_agents (name, email, password, phone) VALUES (?, ?, ?, ?)';
  db.query(sql, [name.trim(), email.toLowerCase(), hashedPassword, phone || ''], (err) => {
    if (err) return res.json({ success: false, message: 'Email already exists.' });
    res.json({ success: true, message: 'Delivery account created!' });
  });
});

// Delivery agent login → returns a delivery token
app.post('/api/delivery/login', loginLimiter, (req, res) => {
  const { email, password } = req.body;
  if (!isEmail(email) || !nonEmpty(password, 100))
    return res.json({ success: false, message: 'Enter a valid email and password.' });
  db.query('SELECT * FROM delivery_agents WHERE email = ?', [email.toLowerCase()], async (err, results) => {
    if (err || results.length === 0)
      return res.json({ success: false, message: 'Invalid email or password.' });
    const agent = results[0];
    const match = await bcrypt.compare(password, agent.password);
    if (!match) return res.json({ success: false, message: 'Invalid email or password.' });
    const token = makeToken({ id: agent.id, role: 'delivery' });
    res.json({ success: true, token, agentId: agent.id, name: agent.name });
  });
});

// Available (unassigned, Pending) donations — the "job board" for agents.
app.get('/api/delivery/available', requireAuth('delivery'), (req, res) => {
  db.query("SELECT * FROM donations WHERE status = 'Pending' AND agent_id IS NULL ORDER BY created_at DESC", (err, results) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, donations: results });
  });
});

// This agent's OWN accepted/active/done donations.
app.get('/api/delivery/mine', requireAuth('delivery'), (req, res) => {
  db.query('SELECT * FROM donations WHERE agent_id = ? ORDER BY created_at DESC', [req.user.id], (err, results) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, donations: results });
  });
});

// Agent ACCEPTS a donation. We only allow it if it's still free (prevents
// two agents grabbing the same one). taken_by stores the agent's name.
app.put('/api/delivery/accept/:id', requireAuth('delivery'), (req, res) => {
  const agentName = (req.body.agentName || '').slice(0, 100);
  const sql = "UPDATE donations SET status='Accepted', agent_id=?, taken_by=? WHERE id=? AND agent_id IS NULL";
  db.query(sql, [req.user.id, agentName, req.params.id], (err, result) => {
    if (err) return res.json({ success: false, message: err.message });
    if (result.affectedRows === 0)
      return res.json({ success: false, message: 'Already taken by another agent.' });
    res.json({ success: true, message: 'Order accepted!' });
  });
});

// Agent updates status (Picked Up / Delivered) — only on THEIR OWN donation.
app.put('/api/delivery/donation/:id', requireAuth('delivery'), (req, res) => {
  const allowedStatus = ['Picked Up', 'Delivered'];
  const { status } = req.body;
  if (!allowedStatus.includes(status))
    return res.json({ success: false, message: 'Invalid status value.' });
  db.query('UPDATE donations SET status = ? WHERE id = ? AND agent_id = ?', [status, req.params.id, req.user.id], (err, result) => {
    if (err) return res.json({ success: false, message: err.message });
    if (result.affectedRows === 0)
      return res.json({ success: false, message: 'Not your order.' });
    res.json({ success: true, message: 'Status updated!' });
  });
});

// =============================================================
//  CONTACT ROUTE
// =============================================================
app.post('/api/contact', (req, res) => {
  const { name, email, message } = req.body;
  if (!nonEmpty(name, 100) || !isEmail(email) || !nonEmpty(message, 2000))
    return res.json({ success: false, message: 'Please fill all fields correctly.' });
  const sql = 'INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)';
  db.query(sql, [name.trim(), email.toLowerCase(), message.trim()], (err) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, message: 'Message sent!' });
  });
});

// Admin reads all contact messages (feedback inbox).
app.get('/api/admin/messages', requireAuth('admin'), (req, res) => {
  db.query('SELECT id, name, email, message, created_at FROM contact_messages ORDER BY created_at DESC', (err, results) => {
    if (err) return res.json({ success: false, message: err.message });
    res.json({ success: true, messages: results });
  });
});

// =============================================================
//  FALLBACKS
// =============================================================
// Any unknown /api/... path → clean JSON 404 (not an HTML error page).
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'API route not found.' });
});

// Catch-all error handler so one bad request never crashes the server.
app.use((err, req, res, next) => {
  console.error('Server error:', err.message);
  res.status(500).json({ success: false, message: 'Something went wrong on the server.' });
});

// =============================================================
//  START SERVER
// =============================================================
const PORT = process.env.PORT || 3000;
app.listen(Number(PORT), process.env.APP_HOST || '0.0.0.0', () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
  console.log(`   Open the site:  http://localhost:${PORT}/index.html`);
});
