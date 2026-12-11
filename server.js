// .ENV
require('dotenv').config();

// Dependencies
const express = require('express');
const path = require('path');
const exSession = require('express-session');
const helmet = require("helmet")
const http = require('http');
const { Server } = require('socket.io');
const { initSupportSocket } = require('./src/services/supportSocket');

// Routes
const authRoutes = require('./src/routes/authRoutes');
const productRoutes = require('./src/routes/productRoutes');
const userRoutes = require('./src/routes/userRoutes');
const contactController = require('./src/controllers/contactController');
const ferryRoutes = require('./src/routes/ferryRoutes');
const webhookController = require('./src/controllers/webhookController');
const adminRoutes = require('./src/routes/adminRoutes');
const accountingRoutes = require('./src/routes/accountingRoutes');
const agentRoutes = require('./src/routes/agentRoutes');

// Variable
const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc:  ["'self'"],
      scriptSrc:   ["'self'", "https://cdn.jsdelivr.net", "https://unpkg.com", "https://static.cloudflareinsights.com"],
      styleSrc:    ["'self'", "https://cdn.jsdelivr.net", "https://fonts.googleapis.com"],
      fontSrc:     ["'self'", "https://fonts.gstatic.com"],
      imgSrc:      ["'self'", "data:", "blob:", "https://cdn.jsdelivr.net", "https://cdn.megaterra.id"],
      frameSrc:    ["'self'", "https://www.google.com", "https://checkout.yokke.co.id", "https://tst.yokke.co.id:7778"],
      connectSrc:  ["'self'", "https://cdn.jsdelivr.net", "https://unpkg.com", "https://cloudflareinsights.com", "https://tst.yokke.co.id:7778", "https://api.yokke.co.id:7778"],
      formAction:  ["'self'", "https://*.yokke.co.id:*", "https://*.yokke.co.id"],
      upgradeInsecureRequests: null,
    }
  }
}));
const PORT = process.env.PORT || 3000;

// Passport for google login
const passport = require('passport');
require('./src/config/passport');

app.use(passport.initialize());

// EJS View Engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'src/views'));

// PG Session
const pgSession = require('connect-pg-simple')(exSession);
const pool = require('./src/config/db');

// Static Page
app.use(express.static(path.join(__dirname, 'public')));

// JSON and URL-encoded middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

const sessionMiddleware = exSession({
  store: new pgSession({
    pool,
    schemaName: 'ota',
    tableName: 'user_sessions',
    pruneSessionInterval: 60 * 15
  }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    sameSite: 'lax',
  }
});
app.use(sessionMiddleware);

// Consistent Data + Live Role Sync
const setLocals = require('./src/middlewares/setLocals');
app.use(setLocals);

app.get("/", (req, res) => {
  res.render('pages/home');
})

app.use('/auth', authRoutes);
app.use('/products', productRoutes);
app.use('/dashboard', userRoutes);
app.use('/admin', adminRoutes);
app.use('/accounting', accountingRoutes);
app.use('/agent', agentRoutes);

app.use('/ferry', ferryRoutes);
app.get('/about', (req, res) => res.render('pages/about'));
app.get('/contact', contactController.renderContactPage);
app.post('/contact/send', contactController.sendMessage);
app.get('/terms', (req, res) => {
  res.render('pages/terms', {
    breadcrumbs: [
      { label: 'Home', url: '/' },
      { label: 'Terms & Conditions' }
    ]
  });
});
app.get('/terms-and-conditions', (req, res) => res.redirect('/terms'));
app.post('/api/webhook/yokke', webhookController.handleWebhook);
app.use((req, res) => {
  res.status(404).render('pages/404', { message: 'Page not found.' });
});

// Listen to PORT
const server = http.createServer(app);
const io = new Server(server);
initSupportSocket(io, sessionMiddleware);

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});