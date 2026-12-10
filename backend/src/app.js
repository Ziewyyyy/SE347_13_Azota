const express = require('express');
const cors = require('cors');
const authRoutes = require('./auth/routes/auth.routes');
const subjectRoutes = require('./subject/routes/subject.routes');
const classRoutes = require('./class/routes/class.routes');
const assignmentRoutes = require('./assignment/routes/assignment.routes');
const questionRoutes = require('./question/routes/question.routes');
const examRoutes = require('./exam/routes/exam.routes');
const notificationRoutes = require('./notification/routes/notification.routes');
const dashboardRoutes = require('./dashboard/routes/dashboard.routes');
const adminRoutes = require('./admin/routes/admin.routes');
const errorHandler = require('./middlewares/error.middleware');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to Azota API',
    status: 'online'
  });
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/subjects', subjectRoutes);
app.use('/api/v1/classes', classRoutes);
app.use('/api/v1/assignments', assignmentRoutes);
app.use('/api/v1/questions', questionRoutes);
app.use('/api/v1/exams', examRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/admin', adminRoutes);

app.use(errorHandler);

module.exports = app;
