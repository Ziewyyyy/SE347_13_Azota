-- ==============================================================================
-- DATABASE SCHEMA BỔ SUNG CHO HỆ THỐNG AZOTA (NHÓM 13)
-- Chạy script này trên PostgreSQL để khởi tạo các bảng phục vụ:
-- Bài tập, Ngân hàng câu hỏi, Đề thi, Lượt thi, Chấm điểm và Thông báo.
-- ==============================================================================

-- 1. BẢNG BÀI TẬP (assignments)
CREATE TABLE IF NOT EXISTS assignments (
    "assignmentId" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "classId" UUID NOT NULL REFERENCES classes("classId") ON DELETE CASCADE,
    "teacherId" UUID NOT NULL REFERENCES teachers("teacherId") ON DELETE CASCADE,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "fileUrl" VARCHAR(500),
    "startTime" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "deadline" TIMESTAMP WITH TIME ZONE NOT NULL,
    "maxScore" NUMERIC(5, 2) DEFAULT 10.00,
    "allowLate" BOOLEAN DEFAULT FALSE,
    "status" VARCHAR(20) DEFAULT 'ACTIVE', -- ACTIVE, CLOSED, ARCHIVED
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_assignments_classId ON assignments("classId");
CREATE INDEX IF NOT EXISTS idx_assignments_teacherId ON assignments("teacherId");

-- 2. BẢNG BÀI NỘP BÀI TẬP (assignment_submissions)
CREATE TABLE IF NOT EXISTS assignment_submissions (
    "submissionId" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "assignmentId" UUID NOT NULL REFERENCES assignments("assignmentId") ON DELETE CASCADE,
    "studentId" UUID NOT NULL REFERENCES students("studentId") ON DELETE CASCADE,
    "content" TEXT,
    "fileUrl" VARCHAR(500),
    "submittedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "status" VARCHAR(20) DEFAULT 'SUBMITTED', -- SUBMITTED, LATE, GRADED
    "score" NUMERIC(5, 2),
    "feedback" TEXT,
    "gradedAt" TIMESTAMP WITH TIME ZONE,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_student_assignment UNIQUE ("assignmentId", "studentId")
);

CREATE INDEX IF NOT EXISTS idx_submissions_assignmentId ON assignment_submissions("assignmentId");
CREATE INDEX IF NOT EXISTS idx_submissions_studentId ON assignment_submissions("studentId");

-- 3. BẢNG NGÂN HÀNG CÂU HỎI (questions)
CREATE TABLE IF NOT EXISTS questions (
    "questionId" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "teacherId" UUID NOT NULL REFERENCES teachers("teacherId") ON DELETE CASCADE,
    "subjectId" UUID NOT NULL REFERENCES subjects("subjectId") ON DELETE CASCADE,
    "type" VARCHAR(30) NOT NULL, -- MULTIPLE_CHOICE, MULTIPLE_ANSWER, TRUE_FALSE, ESSAY
    "content" TEXT NOT NULL,
    "difficulty" VARCHAR(20) DEFAULT 'MEDIUM', -- EASY, MEDIUM, HARD
    "defaultScore" NUMERIC(5, 2) DEFAULT 1.00,
    "status" VARCHAR(20) DEFAULT 'ACTIVE', -- ACTIVE, DISABLED
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_questions_subjectId ON questions("subjectId");
CREATE INDEX IF NOT EXISTS idx_questions_teacherId ON questions("teacherId");

-- 4. BẢNG LỰA CHỌN ĐÁP ÁN (question_options)
CREATE TABLE IF NOT EXISTS question_options (
    "optionId" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "questionId" UUID NOT NULL REFERENCES questions("questionId") ON DELETE CASCADE,
    "content" TEXT NOT NULL,
    "isCorrect" BOOLEAN DEFAULT FALSE,
    "orderIndex" INT DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_options_questionId ON question_options("questionId");

-- 5. BẢNG ĐỀ THI / BÀI KIỂM TRA (exams)
CREATE TABLE IF NOT EXISTS exams (
    "examId" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "classId" UUID NOT NULL REFERENCES classes("classId") ON DELETE CASCADE,
    "teacherId" UUID NOT NULL REFERENCES teachers("teacherId") ON DELETE CASCADE,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "startTime" TIMESTAMP WITH TIME ZONE NOT NULL,
    "endTime" TIMESTAMP WITH TIME ZONE NOT NULL,
    "durationMinutes" INT NOT NULL, -- Thời lượng làm bài (phút)
    "maxAttempts" INT DEFAULT 1,
    "totalScore" NUMERIC(5, 2) DEFAULT 10.00,
    "shuffleQuestions" BOOLEAN DEFAULT FALSE,
    "shuffleAnswers" BOOLEAN DEFAULT FALSE,
    "resultMode" VARCHAR(30) DEFAULT 'VIEW_AFTER_CLOSE', -- VIEW_IMMEDIATELY, VIEW_AFTER_CLOSE, NO_VIEW
    "status" VARCHAR(20) DEFAULT 'DRAFT', -- DRAFT, PUBLISHED, CLOSED
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_exams_classId ON exams("classId");
CREATE INDEX IF NOT EXISTS idx_exams_teacherId ON exams("teacherId");

-- 6. BẢNG CÂU HỎI TRONG ĐỀ THI (exam_questions)
CREATE TABLE IF NOT EXISTS exam_questions (
    "examQuestionId" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "examId" UUID NOT NULL REFERENCES exams("examId") ON DELETE CASCADE,
    "questionId" UUID NOT NULL REFERENCES questions("questionId") ON DELETE CASCADE,
    "score" NUMERIC(5, 2) DEFAULT 1.00,
    "orderIndex" INT DEFAULT 0,
    CONSTRAINT unique_exam_question UNIQUE ("examId", "questionId")
);

CREATE INDEX IF NOT EXISTS idx_exam_questions_examId ON exam_questions("examId");

-- 7. BẢNG LƯỢT THI CỦA SINH VIÊN (exam_attempts)
CREATE TABLE IF NOT EXISTS exam_attempts (
    "attemptId" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "examId" UUID NOT NULL REFERENCES exams("examId") ON DELETE CASCADE,
    "studentId" UUID NOT NULL REFERENCES students("studentId") ON DELETE CASCADE,
    "startedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP WITH TIME ZONE,
    "status" VARCHAR(20) DEFAULT 'IN_PROGRESS', -- IN_PROGRESS, SUBMITTED, AUTO_SUBMITTED, GRADED
    "score" NUMERIC(5, 2),
    "tabSwitchCount" INT DEFAULT 0,
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_attempts_examId ON exam_attempts("examId");
CREATE INDEX IF NOT EXISTS idx_attempts_studentId ON exam_attempts("studentId");

-- 8. BẢNG ĐÁP ÁN SINH VIÊN TRẢ LỜI TRONG LƯỢT THI (student_answers)
CREATE TABLE IF NOT EXISTS student_answers (
    "answerId" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "attemptId" UUID NOT NULL REFERENCES exam_attempts("attemptId") ON DELETE CASCADE,
    "questionId" UUID NOT NULL REFERENCES questions("questionId") ON DELETE CASCADE,
    "selectedOptions" JSONB, -- Mảng UUID các đáp án SV chọn, ví dụ: ["uuid1", "uuid2"]
    "essayAnswer" TEXT, -- Nội dung trả lời tự luận
    "score" NUMERIC(5, 2),
    "isCorrect" BOOLEAN,
    "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_attempt_question UNIQUE ("attemptId", "questionId")
);

CREATE INDEX IF NOT EXISTS idx_student_answers_attemptId ON student_answers("attemptId");

-- 9. BẢNG THÔNG BÁO (notifications)
CREATE TABLE IF NOT EXISTS notifications (
    "notificationId" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL REFERENCES users("userId") ON DELETE CASCADE,
    "title" VARCHAR(255) NOT NULL,
    "message" TEXT NOT NULL,
    "type" VARCHAR(50) DEFAULT 'GENERAL', -- ASSIGNMENT, EXAM, GRADE, GENERAL
    "referenceId" UUID,
    "isRead" BOOLEAN DEFAULT FALSE,
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_userId ON notifications("userId");
