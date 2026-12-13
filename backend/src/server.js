require('dotenv').config();
const { Pool } = require('pg');
const app = require('./app');
const examService = require('./exam/services/exam.service');
const PORT = process.env.PORT || 5000;
const DATABASE_URL = process.env.DATABASE_URL;
const AUTO_SUBMIT_INTERVAL_MS = Math.max(5000, Number(process.env.AUTO_SUBMIT_INTERVAL_MS) || 30000);

if (DATABASE_URL) {
  const pool = new Pool({ connectionString: DATABASE_URL });
  pool.query('SELECT NOW()', (err, res) => {
    if (err) {
      console.error('Database connection error:', err.message);
    } else {
      console.log('PostgreSQL connected successfully at:', res.rows[0].now);
    }
  });
}

let autoSubmitTimer = null;
if (DATABASE_URL && process.env.NODE_ENV !== 'test') {
  autoSubmitTimer = setInterval(() => {
    examService.autoSubmitExpiredAttempts().catch((err) => {
      console.error('Auto-submit expired attempts error:', err.message);
    });
  }, AUTO_SUBMIT_INTERVAL_MS);
  autoSubmitTimer.unref();
}

const server = app.listen(PORT, () => {
  console.log(`Azota backend server is running on port ${PORT}`);
});

process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  if (autoSubmitTimer) {
    clearInterval(autoSubmitTimer);
  }
  server.close(() => {
    console.log('HTTP server closed');
  });
});
