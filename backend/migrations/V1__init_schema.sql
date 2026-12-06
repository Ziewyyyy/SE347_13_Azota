CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==========================================================
-- 1. AUTH & USER TABLES
-- ==========================================================

CREATE TABLE IF NOT EXISTS users (
  "userId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "email" VARCHAR(255) UNIQUE NOT NULL,
  "passwordHash" VARCHAR(255) NOT NULL,
  "fullName" VARCHAR(100) NOT NULL,
  "avatarUrl" VARCHAR(500),
  "role" VARCHAR(20) NOT NULL CHECK ("role" IN ('STUDENT', 'TEACHER', 'ADMIN')),
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE', 'LOCKED', 'DISABLED')),
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS students (
  "studentId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "userId" VARCHAR(50) NOT NULL UNIQUE REFERENCES users("userId") ON DELETE CASCADE,
  "studentCode" VARCHAR(50) UNIQUE,
  "faculty" VARCHAR(100),
  "major" VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS teachers (
  "teacherId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "userId" VARCHAR(50) NOT NULL UNIQUE REFERENCES users("userId") ON DELETE CASCADE,
  "teacherCode" VARCHAR(50) UNIQUE,
  "faculty" VARCHAR(100),
  "department" VARCHAR(100)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_students_student_code ON students("studentCode") WHERE "studentCode" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_teachers_teacher_code ON teachers("teacherCode") WHERE "teacherCode" IS NOT NULL;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  "resetTokenId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "userId" VARCHAR(50) NOT NULL REFERENCES users("userId") ON DELETE CASCADE,
  "token" VARCHAR(255) UNIQUE,
  "otpCode" VARCHAR(10),
  "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "usedAt" TIMESTAMP WITH TIME ZONE,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_sessions (
  "sessionId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "userId" VARCHAR(50) NOT NULL REFERENCES users("userId") ON DELETE CASCADE,
  "refreshTokenHash" TEXT NOT NULL UNIQUE,
  "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "revokedAt" TIMESTAMP WITH TIME ZONE,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS registration_otps (
  "email" VARCHAR(255) PRIMARY KEY,
  "otpCode" VARCHAR(10) NOT NULL,
  "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================================
-- 2. SUBJECT & TEACHER_SUBJECT
-- ==========================================================

CREATE TABLE IF NOT EXISTS subjects (
  "subjectId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "subjectCode" VARCHAR(50) UNIQUE NOT NULL,
  "subjectName" VARCHAR(255) NOT NULL,
  "credits" INTEGER,
  "description" TEXT,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE', 'INACTIVE')),
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS teacher_subjects (
  "teacherId" VARCHAR(50) NOT NULL REFERENCES teachers("teacherId") ON DELETE CASCADE,
  "subjectId" VARCHAR(50) NOT NULL REFERENCES subjects("subjectId") ON DELETE CASCADE,
  PRIMARY KEY ("teacherId", "subjectId")
);

-- ==========================================================
-- 3. CLASS & CLASS_MEMBER
-- ==========================================================

CREATE TABLE IF NOT EXISTS classes (
  "classId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "classCode" VARCHAR(50) UNIQUE NOT NULL,
  "className" VARCHAR(255) NOT NULL,
  "subjectId" VARCHAR(50) NOT NULL REFERENCES subjects("subjectId") ON DELETE RESTRICT,
  "teacherId" VARCHAR(50) NOT NULL REFERENCES teachers("teacherId") ON DELETE RESTRICT,
  "semester" VARCHAR(20),
  "academicYear" INTEGER,
  "inviteCode" VARCHAR(50) UNIQUE NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE', 'CLOSED', 'ARCHIVED')),
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS class_members (
  "classMemberId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "classId" VARCHAR(50) NOT NULL REFERENCES classes("classId") ON DELETE CASCADE,
  "studentId" VARCHAR(50) NOT NULL REFERENCES students("studentId") ON DELETE CASCADE,
  "joinedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE', 'LEFT', 'REMOVED')),
  CONSTRAINT uq_class_student UNIQUE ("classId", "studentId")
);

-- ==========================================================
-- 4. ASSIGNMENT & SUBMISSIONS
-- ==========================================================

CREATE TABLE IF NOT EXISTS assignments (
  "assignmentId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "classId" VARCHAR(50) NOT NULL REFERENCES classes("classId") ON DELETE CASCADE,
  "teacherId" VARCHAR(50) NOT NULL REFERENCES teachers("teacherId") ON DELETE RESTRICT,
  "title" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "startTime" TIMESTAMP WITH TIME ZONE,
  "deadline" TIMESTAMP WITH TIME ZONE NOT NULL,
  "maxScore" NUMERIC(5, 2) DEFAULT 10.00,
  "allowLateSubmission" BOOLEAN NOT NULL DEFAULT FALSE,
  "allowResubmission" BOOLEAN NOT NULL DEFAULT FALSE,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE', 'INACTIVE')),
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assignment_attachments (
  "attachmentId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "assignmentId" VARCHAR(50) NOT NULL REFERENCES assignments("assignmentId") ON DELETE CASCADE,
  "fileName" VARCHAR(255),
  "fileUrl" VARCHAR(500) NOT NULL,
  "fileType" VARCHAR(100),
  "fileSize" BIGINT,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS assignment_submissions (
  "submissionId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "assignmentId" VARCHAR(50) NOT NULL REFERENCES assignments("assignmentId") ON DELETE CASCADE,
  "studentId" VARCHAR(50) NOT NULL REFERENCES students("studentId") ON DELETE CASCADE,
  "content" TEXT,
  "submittedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  "status" VARCHAR(20) NOT NULL DEFAULT 'SUBMITTED' CHECK ("status" IN ('SUBMITTED', 'LATE', 'GRADED')),
  "score" NUMERIC(5, 2),
  "feedback" TEXT,
  "gradedAt" TIMESTAMP WITH TIME ZONE,
  "gradedBy" VARCHAR(50) REFERENCES teachers("teacherId") ON DELETE SET NULL,
  CONSTRAINT uq_assignment_student UNIQUE ("assignmentId", "studentId")
);

CREATE TABLE IF NOT EXISTS assignment_submission_files (
  "fileId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "submissionId" VARCHAR(50) NOT NULL REFERENCES assignment_submissions("submissionId") ON DELETE CASCADE,
  "fileName" VARCHAR(255),
  "fileUrl" VARCHAR(500) NOT NULL,
  "fileType" VARCHAR(100),
  "fileSize" BIGINT,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================================
-- 5. QUESTION BANK & OPTIONS
-- ==========================================================

CREATE TABLE IF NOT EXISTS questions (
  "questionId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "teacherId" VARCHAR(50) NOT NULL REFERENCES teachers("teacherId") ON DELETE RESTRICT,
  "subjectId" VARCHAR(50) NOT NULL REFERENCES subjects("subjectId") ON DELETE RESTRICT,
  "type" VARCHAR(30) NOT NULL CHECK ("type" IN ('MULTIPLE_CHOICE', 'MULTIPLE_ANSWER', 'TRUE_FALSE', 'ESSAY')),
  "content" TEXT NOT NULL,
  "difficulty" VARCHAR(20) NOT NULL CHECK ("difficulty" IN ('EASY', 'MEDIUM', 'HARD')),
  "defaultScore" NUMERIC(5, 2) DEFAULT 1.00,
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE', 'INACTIVE')),
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS question_options (
  "optionId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "questionId" VARCHAR(50) NOT NULL REFERENCES questions("questionId") ON DELETE CASCADE,
  "content" TEXT NOT NULL,
  "isCorrect" BOOLEAN NOT NULL DEFAULT FALSE,
  "optionOrder" INTEGER
);

-- ==========================================================
-- 6. EXAM, ATTEMPT & ANSWERS
-- ==========================================================

CREATE TABLE IF NOT EXISTS exams (
  "examId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "classId" VARCHAR(50) NOT NULL REFERENCES classes("classId") ON DELETE CASCADE,
  "teacherId" VARCHAR(50) NOT NULL REFERENCES teachers("teacherId") ON DELETE RESTRICT,
  "title" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "startTime" TIMESTAMP WITH TIME ZONE,
  "endTime" TIMESTAMP WITH TIME ZONE,
  "durationMinutes" INTEGER NOT NULL,
  "maxAttempts" INTEGER NOT NULL DEFAULT 1,
  "totalScore" NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  "shuffleQuestions" BOOLEAN NOT NULL DEFAULT FALSE,
  "shuffleAnswers" BOOLEAN NOT NULL DEFAULT FALSE,
  "resultMode" VARCHAR(50),
  "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED')),
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exam_questions (
  "examQuestionId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "examId" VARCHAR(50) NOT NULL REFERENCES exams("examId") ON DELETE CASCADE,
  "questionId" VARCHAR(50) NOT NULL REFERENCES questions("questionId") ON DELETE RESTRICT,
  "score" NUMERIC(5, 2) NOT NULL DEFAULT 1.00,
  "orderIndex" INTEGER NOT NULL,
  CONSTRAINT uq_exam_question UNIQUE ("examId", "questionId")
);

CREATE TABLE IF NOT EXISTS exam_attempts (
  "attemptId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "examId" VARCHAR(50) NOT NULL REFERENCES exams("examId") ON DELETE CASCADE,
  "studentId" VARCHAR(50) NOT NULL REFERENCES students("studentId") ON DELETE CASCADE,
  "startedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  "submittedAt" TIMESTAMP WITH TIME ZONE,
  "status" VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS' CHECK ("status" IN ('IN_PROGRESS', 'SUBMITTED', 'AUTO_SUBMITTED', 'GRADED')),
  "comment" TEXT,
  "score" NUMERIC(5, 2),
  "tabSwitchCount" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS student_answers (
  "answerId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "attemptId" VARCHAR(50) NOT NULL REFERENCES exam_attempts("attemptId") ON DELETE CASCADE,
  "questionId" VARCHAR(50) NOT NULL REFERENCES questions("questionId") ON DELETE RESTRICT,
  "answerContent" TEXT,
  "score" NUMERIC(5, 2),
  "isCorrect" BOOLEAN,
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_attempt_question UNIQUE ("attemptId", "questionId")
);

CREATE TABLE IF NOT EXISTS student_answer_options (
  "answerId" VARCHAR(50) NOT NULL REFERENCES student_answers("answerId") ON DELETE CASCADE,
  "optionId" VARCHAR(50) NOT NULL REFERENCES question_options("optionId") ON DELETE CASCADE,
  PRIMARY KEY ("answerId", "optionId")
);

-- ==========================================================
-- 7. NOTIFICATION, SYSTEM SETTINGS & AUDIT LOG
-- ==========================================================

CREATE TABLE IF NOT EXISTS notifications (
  "notificationId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "title" VARCHAR(255) NOT NULL,
  "message" TEXT NOT NULL,
  "createdBy" VARCHAR(50) NOT NULL REFERENCES users("userId") ON DELETE CASCADE,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notification_recipients (
  "notificationId" VARCHAR(50) NOT NULL REFERENCES notifications("notificationId") ON DELETE CASCADE,
  "userId" VARCHAR(50) NOT NULL REFERENCES users("userId") ON DELETE CASCADE,
  "isRead" BOOLEAN NOT NULL DEFAULT FALSE,
  "readAt" TIMESTAMP WITH TIME ZONE,
  PRIMARY KEY ("notificationId", "userId")
);

CREATE TABLE IF NOT EXISTS system_settings (
  "settingKey" VARCHAR(100) PRIMARY KEY,
  "settingValue" TEXT NOT NULL,
  "description" VARCHAR(255),
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
  "auditLogId" VARCHAR(50) PRIMARY KEY DEFAULT uuid_generate_v4(),
  "userId" VARCHAR(50) NOT NULL REFERENCES users("userId") ON DELETE CASCADE,
  "action" VARCHAR(100) NOT NULL,
  "entityType" VARCHAR(100) NOT NULL,
  "entityId" VARCHAR(50),
  "ipAddress" VARCHAR(50),
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
