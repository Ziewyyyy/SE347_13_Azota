const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { randomUUID } = require('node:crypto');
const h = require('./support/database.cjs');
let f;
before(h.start);
after(h.stop);
beforeEach(async () => { f = await h.seed(); });

describe('AUTH / USER / ADMIN - authentication, sessions and profiles', () => {
  it('AUTH-01 requires a token for protected resources', async () => {
    await h.api('GET', '/classes', null, undefined, 401);
  });
  it('AUTH-02 rejects invalid and expired access tokens', async () => {
    await h.api('GET', '/auth/me', { token: 'invalid' }, undefined, 401);
    const token = jwt.sign({ userId: f.student.userId }, process.env.JWT_SECRET, { expiresIn: -1 });
    await h.api('GET', '/auth/me', { token }, undefined, 401);
  });
  for (const identifier of ['student@example.test', 'SV-student']) {
    it(`AUTH-03 logs in using ${identifier}`, async () => {
      const { data } = await h.api('POST', '/auth/login', null, { identifier, password: h.password });
      assert.equal(data.user.userId, f.student.userId);
      assert.ok(data.accessToken && data.refreshToken);
      assert.ok(!('passwordHash' in data.user));
    });
  }
  it('AUTH-04 rejects wrong password', async () => {
    await h.api('POST', '/auth/login', null, { identifier: f.student.email, password: 'wrong' }, 401);
  });
  for (const name of ['locked', 'disabled']) {
    it(`AUTH-05 prevents ${name} accounts from logging in`, async () => {
      await h.api('POST', '/auth/login', null, { identifier: f[name].email, password: h.password }, 403);
    });
  }
  it('AUTH-06 validates required login fields', async () => {
    const result = await h.api('POST', '/auth/login', null, { password: h.password }, 400);
    assert.ok(result.errors.length);
  });
  it('AUTH-07 refreshes a session and rejects its refresh token after logout', async () => {
    const { data } = await h.api('POST', '/auth/login', null, { identifier: f.student.email, password: h.password });
    assert.ok((await h.api('POST', '/auth/refresh-token', null, { refreshToken: data.refreshToken })).data.accessToken);
    await h.api('POST', '/auth/logout', null, { refreshToken: data.refreshToken });
    await h.api('POST', '/auth/refresh-token', null, { refreshToken: data.refreshToken }, 401);
  });
  it('AUTH-08 rejects missing and invalid refresh tokens', async () => {
    await h.api('POST', '/auth/refresh-token', null, {}, 400);
    await h.api('POST', '/auth/refresh-token', null, { refreshToken: 'invalid' }, 401);
  });
  it('AUTH-14 permits multiple logins without refresh token collisions', async () => {
    const body = { identifier: f.student.email, password: h.password };
    const first = (await h.api('POST', '/auth/login', null, body)).data;
    const second = (await h.api('POST', '/auth/login', null, body)).data;
    assert.notEqual(first.refreshToken, second.refreshToken);
    assert.equal((await h.query('SELECT * FROM user_sessions WHERE "userId"=$1', [f.student.userId])).rowCount, 2);
  });
  it('AUTH-09 registers a student with a valid OTP, hashes password and consumes OTP', async () => {
    const email = 'new@example.test';
    await h.query('INSERT INTO registration_otps (email,"otpCode","expiresAt") VALUES ($1,$2,$3)', [email, '123456', h.time(5)]);
    const { data } = await h.api('POST', '/auth/register', null, { email, otp: '123456', password: h.password, fullName: 'New student', role: 'STUDENT', code: 'NEW-01' }, 201);
    const stored = await h.row('SELECT * FROM users WHERE email=$1', [email]);
    assert.ok(await bcrypt.compare(h.password, stored.passwordHash));
    assert.ok(!('passwordHash' in data.user));
    assert.equal((await h.query('SELECT * FROM registration_otps WHERE email=$1', [email])).rowCount, 0);
    assert.ok(await h.row('SELECT * FROM students WHERE "userId"=$1', [stored.userId]));
  });
  it('AUTH-10 rejects expired OTP and does not create user', async () => {
    const email = 'expired@example.test';
    await h.query('INSERT INTO registration_otps (email,"otpCode","expiresAt") VALUES ($1,$2,$3)', [email, '123456', h.time(-1)]);
    await h.api('POST', '/auth/register', null, { email, otp: '123456', password: h.password, fullName: 'Expired OTP', role: 'STUDENT' }, 400);
    assert.equal((await h.query('SELECT * FROM users WHERE email=$1', [email])).rowCount, 0);
  });
  it('AUTH-11 does not allow public registration as ADMIN', async () => {
    await h.api('POST', '/auth/register', null, { email: 'admin2@example.test', otp: '123456', password: h.password, fullName: 'Admin attempt', role: 'ADMIN' }, 400);
  });
  it('AUTH-12 password reset consumes OTP and revokes previous refresh sessions', async () => {
    const { data } = await h.api('POST', '/auth/login', null, { identifier: f.student.email, password: h.password });
    await h.query('INSERT INTO registration_otps (email,"otpCode","expiresAt") VALUES ($1,$2,$3)', [f.student.email, '123456', h.time(5)]);
    const body = { email: f.student.email, otp: '123456', newPassword: 'Changed-test-123!' };
    await h.api('POST', '/auth/forgot-password/reset', null, body);
    await h.api('POST', '/auth/refresh-token', null, { refreshToken: data.refreshToken }, 401);
    await h.api('POST', '/auth/forgot-password/reset', null, body, 400);
    await h.api('POST', '/auth/login', null, { identifier: f.student.email, password: body.newPassword });
  });
  it('USER-01 returns own profile without password hash', async () => {
    const { data } = await h.api('GET', '/auth/me', f.student);
    assert.equal(data.userId, f.student.userId);
    assert.ok(!('passwordHash' in data));
  });
  it('USER-02 changes name without allowing role or code escalation', async () => {
    await h.api('PUT', '/auth/profile', f.student, { fullName: 'Updated name', role: 'ADMIN', studentCode: 'HACK' });
    const { data } = await h.api('GET', '/auth/me', f.student);
    assert.equal(data.fullName, 'Updated name');
    assert.equal(data.role, 'STUDENT');
    assert.equal(data.studentCode, f.student.studentCode);
  });
  it('AUTH-13 requires the old password and enforces new password length', async () => {
    await h.api('POST', '/auth/change-password', f.student, { oldPassword: 'wrong', newPassword: 'Changed-test-123!' }, 400);
    await h.api('POST', '/auth/change-password', f.student, { oldPassword: h.password, newPassword: 'short' }, 400);
    await h.api('POST', '/auth/change-password', f.student, { oldPassword: h.password, newPassword: 'Changed-test-123!' });
    await h.api('POST', '/auth/login', null, { identifier: f.student.email, password: 'Changed-test-123!' });
  });
  it('ADMIN-01 filters users and never returns password hashes', async () => {
    const result = await h.api('GET', '/admin/users?role=STUDENT&status=ACTIVE&page=1&limit=1', f.admin);
    assert.equal(result.users.length, 1);
    assert.equal(result.total, 2);
    assert.equal(result.totalPages, 2);
    assert.equal(result.users[0].role, 'STUDENT');
    assert.ok(!('passwordHash' in result.users[0]));
  });
  for (const actor of ['student', 'teacher']) {
    it(`ADMIN-02 blocks ${actor} from admin APIs`, async () => {
      await h.api('GET', '/admin/users', f[actor], undefined, 403);
      await h.api('PATCH', `/admin/users/${f.student.userId}/status`, f[actor], { status: 'LOCKED' }, 403);
    });
  }
  it('ADMIN-03 locks/unlocks an account and validates status', async () => {
    await h.api('PATCH', `/admin/users/${f.student.userId}/status`, f.admin, { status: 'LOCKED' });
    await h.api('POST', '/auth/login', null, { identifier: f.student.email, password: h.password }, 403);
    await h.api('PATCH', `/admin/users/${f.student.userId}/status`, f.admin, { status: 'ACTIVE' });
    await h.api('POST', '/auth/login', null, { identifier: f.student.email, password: h.password });
    await h.api('PATCH', `/admin/users/${f.student.userId}/status`, f.admin, { status: 'UNKNOWN' }, 400);
  });
});

describe('SUBJECT / CLASS - administration and class membership', () => {
  it('SUBJECT-01 admin creates, searches and updates subject; duplicates are rejected', async () => {
    const body = { subjectCode: 'IT001', subjectName: 'Intro programming', credits: 3 };
    const { data } = await h.api('POST', '/subjects', f.admin, body, 201);
    await h.api('POST', '/subjects', f.admin, body, 409);
    await h.api('PUT', `/subjects/${data.subjectId}`, f.admin, { subjectName: 'Updated subject' });
    assert.equal((await h.api('GET', '/subjects?search=IT001', f.admin)).data[0].subjectName, 'Updated subject');
  });
  it('SUBJECT-02 denies teacher and student subject creation', async () => {
    for (const actor of [f.teacher, f.student]) await h.api('POST', '/subjects', actor, { subjectCode: 'XX', subjectName: 'Denied' }, 403);
  });
  it('SUBJECT-03 deactivates an in-use subject and preserves classes', async () => {
    const result = await h.api('DELETE', `/subjects/${f.subject.subjectId}`, f.admin);
    assert.equal(result.data.deactivated, true);
    assert.equal((await h.row('SELECT status FROM subjects WHERE "subjectId"=$1', [f.subject.subjectId])).status, 'INACTIVE');
    assert.equal((await h.query('SELECT * FROM classes')).rowCount, 2);
  });
  it('CLASS-01 creates a class with an invite code and rejects duplicate class code', async () => {
    const body = { classCode: 'NEW-CLASS', className: 'New class', subjectId: f.subject.subjectId, teacherId: f.teacher.teacherId, academicYear: 2026 };
    assert.ok((await h.api('POST', '/classes', f.admin, body, 201)).data.inviteCode);
    await h.api('POST', '/classes', f.admin, body, 409);
    await h.api('POST', '/classes', f.student, body, 403);
  });
  it('CLASS-02 student sees only joined classes', async () => {
    const result = await h.api('GET', '/classes', f.student);
    assert.deepEqual(result.data.map(c => c.classId), [f.classroom.classId]);
  });
  it('CLASS-03 joins by invite code and duplicate joins do not create members', async () => {
    await h.api('POST', '/classes/join', f.outsider, { inviteCode: f.classroom.inviteCode });
    await h.api('POST', '/classes/join', f.outsider, { inviteCode: f.classroom.inviteCode }, 409);
    assert.equal((await h.query('SELECT * FROM class_members WHERE "classId"=$1 AND "studentId"=$2', [f.classroom.classId, f.outsider.studentId])).rowCount, 1);
  });
  it('CLASS-04 rejects invalid invite code and closed class', async () => {
    await h.api('POST', '/classes/join', f.outsider, { inviteCode: 'INVALID' }, 404);
    await h.query('UPDATE classes SET status=\'CLOSED\' WHERE "classId"=$1', [f.classroom.classId]);
    await h.api('POST', '/classes/join', f.outsider, { inviteCode: f.classroom.inviteCode }, 409);
  });
  it('CLASS-05 leaving preserves membership history and allows rejoining', async () => {
    await h.api('POST', `/classes/${f.classroom.classId}/leave`, f.student);
    assert.equal((await h.row('SELECT status FROM class_members WHERE "studentId"=$1', [f.student.studentId])).status, 'LEFT');
    await h.api('POST', '/classes/join', f.student, { inviteCode: f.classroom.inviteCode });
    assert.equal((await h.row('SELECT status FROM class_members WHERE "studentId"=$1', [f.student.studentId])).status, 'ACTIVE');
  });
  it('CLASS-06 teacher lists only own classes even with an attacker-supplied filter', async () => {
    const own = await h.api('GET', '/classes', f.teacher);
    assert.ok(own.data.every(c => c.teacherId === f.teacher.teacherId));
    const forged = await h.api('GET', `/classes?teacherId=${f.otherTeacher.teacherId}`, f.teacher);
    assert.ok(forged.data.every(c => c.teacherId === f.teacher.teacherId));
  });
  it('CLASS-07 rejects another teacher editing a class', async () => {
    await h.api('PUT', `/classes/${f.classroom.classId}`, f.otherTeacher, { className: 'Forged class' }, 403);
    assert.equal((await h.row('SELECT "className" FROM classes WHERE "classId"=$1', [f.classroom.classId])).className, f.classroom.className);
  });
  it('CLASS-08 denies outsider students access to class detail and roster', async () => {
    await h.api('GET', `/classes/${f.classroom.classId}`, f.outsider, undefined, 403);
    await h.api('GET', `/classes/${f.classroom.classId}/students`, f.outsider, undefined, 403);
  });
  it('CLASS-09 owning teacher reads roster and removes membership without deleting work', async () => {
    const a = await h.assignment(f);
    await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content: 'Preserve this' });
    assert.equal((await h.api('GET', `/classes/${f.classroom.classId}/students`, f.teacher)).data.totalStudents, 1);
    await h.api('DELETE', `/classes/${f.classroom.classId}/students/${f.student.studentId}`, f.otherTeacher, undefined, 403);
    await h.api('DELETE', `/classes/${f.classroom.classId}/students/${f.student.studentId}`, f.teacher);
    assert.equal((await h.row('SELECT status FROM class_members WHERE "studentId"=$1', [f.student.studentId])).status, 'REMOVED');
    assert.equal((await h.query('SELECT * FROM assignment_submissions')).rowCount, 1);
    await h.api('GET', `/assignments/${a.assignmentId}/my-submission`, f.student, undefined, 403);
  });
  it('CLASS-10 teacher cannot assign own new class to another teacher', async () => {
    await h.api('POST', '/classes', f.teacher, { classCode: 'SPOOF', className: 'Spoofed teacher',
      subjectId: f.subject.subjectId, teacherId: f.otherTeacher.teacherId }, 403);
    await h.api('PUT', `/classes/${f.classroom.classId}`, f.teacher, { teacherId: f.otherTeacher.teacherId }, 403);
  });
});

describe('ASSIGN / GRADE - assignments, submissions, deadlines and scores', () => {
  it('ASSIGN-01 teacher creates assignment; another teacher cannot', async () => {
    const body = { title: 'Create assignment via HTTP', deadline: h.time(60), maxScore: 10 };
    const result = await h.api('POST', `/classes/${f.classroom.classId}/assignments`, f.teacher, body, 201);
    assert.ok(await h.row('SELECT * FROM assignments WHERE "assignmentId"=$1', [result.data.assignmentId]));
    await h.api('POST', `/classes/${f.classroom.classId}/assignments`, f.otherTeacher, body, 403);
  });
  it('ASSIGN-02 validates assignment input', async () => {
    await h.api('POST', `/classes/${f.classroom.classId}/assignments`, f.teacher, { title: 'a', deadline: h.time(60), maxScore: -1 }, 400);
  });
  it('ASSIGN-03 teacher updates assignment through the API', async () => {
    const a = await h.assignment(f);
    const { data } = await h.api('PUT', `/assignments/${a.assignmentId}`, f.teacher, { title: 'Updated assignment' });
    assert.equal(data.title, 'Updated assignment');
  });
  it('ASSIGN-04 student submits and reads own saved work', async () => {
    const a = await h.assignment(f);
    const { data } = await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content: 'My submission' });
    assert.equal(data.status, 'SUBMITTED');
    assert.equal((await h.api('GET', `/assignments/${a.assignmentId}/my-submission`, f.student)).data.content, 'My submission');
  });
  it('ASSIGN-05 returns null before submission and rejects empty work', async () => {
    const a = await h.assignment(f);
    assert.equal((await h.api('GET', `/assignments/${a.assignmentId}/my-submission`, f.student)).data, null);
    await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, {}, 400);
  });
  it('ASSIGN-06 rejects outsiders submitting work', async () => {
    const a = await h.assignment(f);
    await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.outsider, { content: 'Outsider' }, 403);
  });
  it('ASSIGN-07 rejects late work when disabled and records LATE when allowed', async () => {
    const a = await h.assignment(f, { deadline: h.time(-5) });
    await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content: 'Late' }, 403);
    await h.query('UPDATE assignments SET "allowLateSubmission"=true WHERE "assignmentId"=$1', [a.assignmentId]);
    assert.equal((await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content: 'Late' })).data.status, 'LATE');
  });
  it('ASSIGN-08 repeated requests keep one current submission', async () => {
    const a = await h.assignment(f, { allowResubmission: true });
    for (const content of ['First', 'Second']) await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content });
    assert.equal((await h.query('SELECT * FROM assignment_submissions WHERE "assignmentId"=$1', [a.assignmentId])).rowCount, 1);
    assert.equal((await h.api('GET', `/assignments/${a.assignmentId}/my-submission`, f.student)).data.content, 'Second');
  });
  it('ASSIGN-09 blocks submission before the configured start time', async () => {
    const a = await h.assignment(f, { startTime: h.time(10) });
    await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content: 'Too early' }, 403);
  });
  it('ASSIGN-10 does not overwrite work when resubmission is disabled', async () => {
    const a = await h.assignment(f);
    await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content: 'Original' });
    await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content: 'Overwrite' }, 403);
    assert.equal((await h.api('GET', `/assignments/${a.assignmentId}/my-submission`, f.student)).data.content, 'Original');
  });
  it('ASSIGN-11 denies outsiders reading assignment detail/list', async () => {
    const a = await h.assignment(f);
    await h.api('GET', `/assignments/${a.assignmentId}`, f.outsider, undefined, 403);
    await h.api('GET', `/classes/${f.classroom.classId}/assignments`, f.outsider, undefined, 403);
  });
  it('GRADE-01 stores score, feedback and grade timestamp', async () => {
    const a = await h.assignment(f);
    const { data: submission } = await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content: 'Ready to grade' });
    const { data } = await h.api('POST', `/assignments/submissions/${submission.submissionId}/grade`, f.teacher, { score: 8.5, feedback: 'Good work' });
    assert.equal(Number(data.score), 8.5);
    assert.equal(data.status, 'GRADED');
    assert.equal(data.feedback, 'Good work');
    assert.ok(data.gradedAt);
  });
  it('GRADE-02 rejects negative/excessive score and wrong teacher', async () => {
    const a = await h.assignment(f);
    const { data: s } = await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content: 'Grade me' });
    for (const score of [-1, 11]) await h.api('POST', `/assignments/submissions/${s.submissionId}/grade`, f.teacher, { score }, 400);
    await h.api('POST', `/assignments/submissions/${s.submissionId}/grade`, f.otherTeacher, { score: 5 }, 403);
    assert.equal((await h.row('SELECT score FROM assignment_submissions WHERE "submissionId"=$1', [s.submissionId])).score, null);
  });
  it('ASSIGN-12 deactivation preserves submissions and prevents further submission', async () => {
    const a = await h.assignment(f);
    await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content: 'History' });
    await h.api('DELETE', `/assignments/${a.assignmentId}`, f.teacher);
    assert.equal((await h.query('SELECT * FROM assignment_submissions WHERE "assignmentId"=$1', [a.assignmentId])).rowCount, 1);
    await h.api('POST', `/assignments/${a.assignmentId}/submit`, f.student, { content: 'After delete' }, 404);
  });
});

describe('QUESTION / EXAM - question bank and exam publishing', () => {
  const options = [{ content: 'Correct', isCorrect: true }, { content: 'Incorrect', isCorrect: false }];
  for (const type of ['MULTIPLE_CHOICE', 'MULTIPLE_ANSWER', 'TRUE_FALSE', 'ESSAY']) {
    it(`QUESTION-01 creates ${type} question through API`, async () => {
      const { data } = await h.api('POST', '/questions', f.teacher, { subjectId: f.subject.subjectId, type, content: 'What is the answer?', difficulty: 'EASY', options: type === 'ESSAY' ? [] : options }, 201);
      assert.equal(data.type, type);
      assert.ok(await h.row('SELECT * FROM questions WHERE "questionId"=$1', [data.questionId]));
    });
  }
  it('QUESTION-02 validates correct-option cardinality and blocks students', async () => {
    const body = { subjectId: f.subject.subjectId, type: 'MULTIPLE_CHOICE', content: 'Invalid options', options: options.map(o => ({ ...o, isCorrect: true })) };
    await h.api('POST', '/questions', f.teacher, body, 400);
    await h.api('POST', '/questions', f.student, body, 403);
  });
  it('QUESTION-03 denies edits by a different teacher and uses soft delete', async () => {
    const q = await h.question(f);
    await h.api('PUT', `/questions/${q.questionId}`, f.otherTeacher, { content: 'Unauthorized edit' }, 403);
    await h.api('DELETE', `/questions/${q.questionId}`, f.teacher);
    assert.equal((await h.row('SELECT status FROM questions WHERE "questionId"=$1', [q.questionId])).status, 'INACTIVE');
  });
  it('QUESTION-04 enforces ownership on question detail and returns real pagination total', async () => {
    const q1 = await h.question(f);
    await h.question(f);
    await h.api('GET', `/questions/${q1.questionId}`, f.otherTeacher, undefined, 403);
    const page = await h.api('GET', '/questions?page=1&limit=1', f.teacher);
    assert.equal(page.data.length, 1);
    assert.equal(page.total, 2);
  });
  it('QUESTION-05 protects historical attempts from option edits and question soft delete', async () => {
    const e = await h.exam(f);
    const a = await h.startAttempt(f, e);
    await h.answer(f, e, a);
    await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {});
    await h.api('PUT', `/questions/${e.question.questionId}`, f.teacher, {
      options: [{ content: 'Changed A', isCorrect: true }, { content: 'Changed B', isCorrect: false }]
    }, 409);
    await h.api('DELETE', `/questions/${e.question.questionId}`, f.teacher);
    const result = await h.api('GET', `/exams/${e.examId}/my-result`, f.student);
    assert.equal(result.data.questions.length, 1);
    assert.equal(result.data.questions[0].selectedOptions.length, 1);
  });
  it('EXAM-01 teacher creates DRAFT exam; student and other teacher cannot create', async () => {
    const body = { title: 'HTTP Exam', startTime: h.time(-5), endTime: h.time(60), durationMinutes: 30 };
    const result = await h.api('POST', `/classes/${f.classroom.classId}/exams`, f.teacher, body, 201);
    assert.equal(result.data.status, 'DRAFT');
    for (const actor of [f.otherTeacher, f.student]) await h.api('POST', `/classes/${f.classroom.classId}/exams`, actor, body, 403);
  });
  it('EXAM-02 rejects end before start', async () => {
    await h.api('POST', `/classes/${f.classroom.classId}/exams`, f.teacher,
      { title: 'Invalid time exam', startTime: h.time(60), endTime: h.time(30), durationMinutes: 30 }, 400);
  });
  it('EXAM-03 cannot publish an empty exam; publishes after adding questions', async () => {
    const e = await h.exam(f, { status: 'DRAFT' });
    await h.query('DELETE FROM exam_questions WHERE "examId"=$1', [e.examId]);
    await h.api('PATCH', `/exams/${e.examId}/publish`, f.teacher, {}, 400);
    await h.api('POST', `/exams/${e.examId}/questions`, f.teacher, { questions: [{ questionId: e.question.questionId, score: 10, orderIndex: 0 }] });
    assert.equal((await h.api('PATCH', `/exams/${e.examId}/publish`, f.teacher, {})).data.status, 'PUBLISHED');
  });
  it('EXAM-04 exam intro enforces time window on canAttempt and blocks other teachers', async () => {
    const futureExam = await h.exam(f, { startTime: h.time(15), endTime: h.time(60) });
    const intro = (await h.api('GET', `/exams/${futureExam.examId}/intro`, f.student)).data;
    assert.equal(intro.canAttempt, false);
    await h.api('GET', `/exams/${futureExam.examId}/intro`, f.otherTeacher, undefined, 403);
  });
  it('EXAM-05 blocks structural exam changes and adding questions once attempts exist', async () => {
    const e = await h.exam(f);
    await h.startAttempt(f, e);
    const extraQuestion = await h.question(f);
    await h.api('POST', `/exams/${e.examId}/questions`, f.teacher,
      { questions: [{ questionId: extraQuestion.questionId, score: 5, orderIndex: 1 }] }, 409);
    await h.api('PUT', `/exams/${e.examId}`, f.teacher, { durationMinutes: 90 }, 409);
    await h.api('PUT', `/exams/${e.examId}`, f.teacher, { title: 'Updated title only' }, 200);
    await h.api('PUT', `/exams/${e.examId}`, f.teacher, { endTime: h.time(-60) }, 400);
  });
});

describe('ATTEMPT / EXAM-GRADE / RESULT - timed exam lifecycle', () => {
  it('ATTEMPT-01 starts and resumes one active attempt without revealing correct answers', async () => {
    const e = await h.exam(f);
    const a = await h.startAttempt(f, e);
    const again = await h.startAttempt(f, e);
    assert.equal(a.attemptId, again.attemptId);
    assert.ok(Date.parse(a.expiresAt) > Date.parse(a.serverTime));
    assert.ok(a.questions.every(q => q.options.every(o => !('isCorrect' in o))));
    assert.equal((await h.query('SELECT * FROM exam_attempts')).rowCount, 1);
  });
  for (const [name, override, expected] of [
    ['draft', { status: 'DRAFT' }, 403], ['closed', { status: 'CLOSED' }, 403],
    ['not opened', { startTime: h.time(10) }, 403], ['ended', { endTime: h.time(-1) }, 403],
  ]) {
    it(`ATTEMPT-02 refuses ${name} exam`, async () => {
      const e = await h.exam(f, override);
      await h.api('POST', `/exams/${e.examId}/attempts`, f.student, {}, expected);
      assert.equal((await h.query('SELECT * FROM exam_attempts')).rowCount, 0);
    });
  }
  it('ATTEMPT-03 refuses students outside the class', async () => {
    const e = await h.exam(f);
    await h.api('POST', `/exams/${e.examId}/attempts`, f.outsider, {}, 403);
  });
  it('ATTEMPT-04 refuses additional attempts after maxAttempts', async () => {
    const e = await h.exam(f);
    const a = await h.startAttempt(f, e);
    await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {});
    await h.api('POST', `/exams/${e.examId}/attempts`, f.student, {}, 403);
  });
  it('ATTEMPT-05 auto-save upserts one answer and restores it on resume', async () => {
    const e = await h.exam(f);
    const a = await h.startAttempt(f, e);
    await h.answer(f, e, a);
    await h.answer(f, e, a, [e.question.options[1].optionId]);
    const resumed = await h.startAttempt(f, e);
    assert.deepEqual(resumed.savedAnswers[0].selectedOptions, [e.question.options[1].optionId]);
    assert.equal((await h.query('SELECT * FROM student_answers')).rowCount, 1);
  });
  it('ATTEMPT-06 denies saving answers in someone else\'s attempt', async () => {
    const e = await h.exam(f), a = await h.startAttempt(f, e);
    await h.api('PATCH', `/exams/attempts/${a.attemptId}/answers`, f.outsider, { questionId: e.question.questionId, selectedOptions: [e.question.options[0].optionId] }, 403);
    assert.equal((await h.query('SELECT * FROM student_answers')).rowCount, 0);
  });
  it('ATTEMPT-07 denies answers for a question outside the exam', async () => {
    const e = await h.exam(f), a = await h.startAttempt(f, e), alien = await h.question(f);
    await h.api('PATCH', `/exams/attempts/${a.attemptId}/answers`, f.student, { questionId: alien.questionId, selectedOptions: [alien.options[0].optionId] }, 400);
    assert.equal((await h.query('SELECT * FROM student_answers')).rowCount, 0);
  });
  it('ATTEMPT-08 denies saving after server deadline', async () => {
    const e = await h.exam(f), a = await h.startAttempt(f, e);
    await h.query('UPDATE exam_attempts SET "startedAt"=$1 WHERE "attemptId"=$2', [h.time(-40), a.attemptId]);
    await h.api('PATCH', `/exams/attempts/${a.attemptId}/answers`, f.student, { questionId: e.question.questionId, selectedOptions: [] }, 403);
  });
  it('ATTEMPT-11 refuses an option belonging to another question', async () => {
    const e = await h.exam(f), a = await h.startAttempt(f, e), alien = await h.question(f);
    await h.api('PATCH', `/exams/attempts/${a.attemptId}/answers`, f.student,
      { questionId: e.question.questionId, selectedOptions: [alien.options[0].optionId] }, 400);
  });
  it('ANTI-01 records own tab switch but rejects another student', async () => {
    const e = await h.exam(f), a = await h.startAttempt(f, e);
    await h.api('POST', `/exams/attempts/${a.attemptId}/tab-switch`, f.outsider, {}, 403);
    await h.api('POST', `/exams/attempts/${a.attemptId}/tab-switch`, f.student, {});
    assert.equal((await h.row('SELECT "tabSwitchCount" FROM exam_attempts WHERE "attemptId"=$1', [a.attemptId])).tabSwitchCount, 1);
  });
  it('ATTEMPT-09 refuses submitting someone else\'s attempt', async () => {
    const e = await h.exam(f), a = await h.startAttempt(f, e);
    await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.outsider, {}, 403);
    assert.equal((await h.row('SELECT status FROM exam_attempts WHERE "attemptId"=$1', [a.attemptId])).status, 'IN_PROGRESS');
  });
  it('ATTEMPT-10 repeated submit does not duplicate result or mutate score', async () => {
    const e = await h.exam(f), a = await h.startAttempt(f, e);
    await h.answer(f, e, a);
    await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {});
    await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {}, 400);
    const stored = await h.row('SELECT * FROM exam_attempts WHERE "attemptId"=$1', [a.attemptId]);
    assert.equal(Number(stored.score), 10);
    assert.equal((await h.query('SELECT * FROM exam_attempts')).rowCount, 1);
    await h.api('PATCH', `/exams/attempts/${a.attemptId}/answers`, f.student, { questionId: e.question.questionId, selectedOptions: [] }, 400);
  });
  for (const type of ['MULTIPLE_CHOICE', 'MULTIPLE_ANSWER', 'TRUE_FALSE']) {
    for (const correct of [true, false]) {
      it(`EXAM-GRADE-01 grades ${type} ${correct ? 'correct' : 'incorrect'} answers`, async () => {
        const e = await h.exam(f, { type }), a = await h.startAttempt(f, e);
        const selected = e.question.options.filter(o => correct ? o.isCorrect : !o.isCorrect).map(o => o.optionId);
        await h.answer(f, e, a, selected);
        const result = await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {});
        assert.equal(Number(result.score), correct ? 10 : 0);
        assert.equal(result.status, 'GRADED');
        assert.equal(Number((await h.row('SELECT score FROM exam_attempts WHERE "attemptId"=$1', [a.attemptId])).score), correct ? 10 : 0);
      });
    }
  }
  it('EXAM-GRADE-02 leaves unanswered objective questions at zero', async () => {
    const e = await h.exam(f), a = await h.startAttempt(f, e);
    assert.equal(Number((await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {})).score), 0);
  });
  it('EXAM-GRADE-06 gives no full credit for a partial multiple-answer selection', async () => {
    const e = await h.exam(f, { type: 'MULTIPLE_ANSWER' }), a = await h.startAttempt(f, e);
    await h.answer(f, e, a, [e.question.options[0].optionId]);
    assert.equal(Number((await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {})).score), 0);
  });
  it('EXAM-GRADE-07 keeps essay pending until all essay questions are graded and caps total', async () => {
    const e = await h.exam(f, { type: 'ESSAY' });
    const second = await h.question(f, 'ESSAY');
    await h.query('INSERT INTO exam_questions ("examId","questionId",score,"orderIndex") VALUES ($1,$2,10,1)', [e.examId, second.questionId]);
    const a = await h.startAttempt(f, e);
    await h.answer(f, e, a, [], 'First essay');
    await h.api('PATCH', `/exams/attempts/${a.attemptId}/answers`, f.student, { questionId: second.questionId, essayAnswer: 'Second essay' });
    await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {});
    await h.api('POST', `/exams/attempts/${a.attemptId}/grade-essay`, f.teacher, { questionId: e.question.questionId, score: 8 });
    assert.equal((await h.row('SELECT status FROM exam_attempts WHERE "attemptId"=$1', [a.attemptId])).status, 'SUBMITTED');
    const result = await h.api('POST', `/exams/attempts/${a.attemptId}/grade-essay`, f.teacher, { questionId: second.questionId, score: 8 });
    assert.equal(Number(result.score), 10);
    assert.equal((await h.row('SELECT status FROM exam_attempts WHERE "attemptId"=$1', [a.attemptId])).status, 'GRADED');
  });
  it('EXAM-GRADE-08 serializes concurrent essay grades and preserves responses', async () => {
    const e = await h.exam(f, { type: 'ESSAY' });
    const second = await h.question(f, 'ESSAY');
    await h.query('INSERT INTO exam_questions ("examId","questionId",score,"orderIndex") VALUES ($1,$2,5,1)', [e.examId, second.questionId]);
    const a = await h.startAttempt(f, e);
    await h.answer(f, e, a, [], 'First essay');
    await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {});
    const path = `/exams/attempts/${a.attemptId}/grade-essay`;
    await Promise.all([
      h.api('POST', path, f.teacher, { questionId: e.question.questionId, score: 4 }),
      h.api('POST', path, f.teacher, { questionId: second.questionId, score: 0 }),
    ]);
    const detail = (await h.api('GET', `/exams/attempts/${a.attemptId}`, f.teacher)).data;
    assert.equal(detail.status, 'GRADED');
    assert.equal(Number(detail.score), 4);
    assert.equal(detail.questions.find(q => q.questionId === e.question.questionId).essayAnswer, 'First essay');
    assert.equal(Number(detail.questions.find(q => q.questionId === second.questionId).earnedScore), 0);
  });
  it('EXAM-GRADE-03 server expiration forces AUTO_SUBMITTED using saved answers', async () => {
    const e = await h.exam(f), a = await h.startAttempt(f, e);
    await h.answer(f, e, a);
    await h.query('UPDATE exam_attempts SET "startedAt"=$1 WHERE "attemptId"=$2', [h.time(-40), a.attemptId]);
    const result = await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {});
    assert.equal(result.status, 'AUTO_SUBMITTED');
    assert.equal(Number(result.score), 10);
  });
  it('EXAM-GRADE-04 saves essay text and lets owning teacher grade manually', async () => {
    const e = await h.exam(f, { type: 'ESSAY' }), a = await h.startAttempt(f, e);
    await h.answer(f, e, a, [], 'My essay response');
    assert.equal((await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {})).status, 'SUBMITTED');
    await h.api('POST', `/exams/attempts/${a.attemptId}/grade-essay`, f.otherTeacher, { questionId: e.question.questionId, score: 8 }, 403);
    const result = await h.api('POST', `/exams/attempts/${a.attemptId}/grade-essay`, f.teacher, { questionId: e.question.questionId, score: 8 });
    assert.equal(Number(result.score), 8);
    const viewed = await h.api('GET', `/exams/${e.examId}/my-result`, f.student);
    assert.equal(viewed.data.questions[0].essayAnswer, 'My essay response');
  });
  it('EXAM-GRADE-05 refuses essay score above question maximum', async () => {
    const e = await h.exam(f, { type: 'ESSAY' }), a = await h.startAttempt(f, e);
    await h.answer(f, e, a, [], 'Essay');
    await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {});
    await h.api('POST', `/exams/attempts/${a.attemptId}/grade-essay`, f.teacher, { questionId: e.question.questionId, score: 11 }, 400);
  });
  for (const resultMode of ['NO_VIEW', 'VIEW_AFTER_CLOSE']) {
    it(`RESULT-01 hides score and answers for ${resultMode} before publication`, async () => {
      const e = await h.exam(f, { resultMode }), a = await h.startAttempt(f, e);
      await h.answer(f, e, a);
      const submitted = await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {});
      assert.equal(submitted.canViewResult, false);
      assert.equal(submitted.score, null);
      assert.equal(submitted.questions, null);
      const viewed = (await h.api('GET', `/exams/${e.examId}/my-result`, f.student)).data;
      assert.equal(viewed.score, null);
      assert.equal(viewed.questions, null);
      const exams = (await h.api('GET', `/classes/${f.classroom.classId}/exams`, f.student)).data;
      assert.equal(exams.find(item => item.examId === e.examId).myHighestScore, null);
    });
  }
  it('RESULT-02 reveals VIEW_AFTER_CLOSE result only once closed', async () => {
    const e = await h.exam(f, { resultMode: 'VIEW_AFTER_CLOSE' }), a = await h.startAttempt(f, e);
    await h.answer(f, e, a);
    await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {});
    await h.query('UPDATE exams SET status=\'CLOSED\' WHERE "examId"=$1', [e.examId]);
    const { data } = await h.api('GET', `/exams/${e.examId}/my-result`, f.student);
    assert.equal(data.canViewResult, true);
    assert.equal(Number(data.score), 10);
    assert.ok(data.questions[0].options.some(o => o.isCorrect));
  });
  it('RESULT-03 prevents another teacher reading attempts', async () => {
    const e = await h.exam(f);
    await h.startAttempt(f, e);
    await h.api('GET', `/exams/${e.examId}/attempts`, f.otherTeacher, undefined, 403);
  });
  it('ATTEMPT-12 keeps shuffled question and option order stable on refresh', async () => {
    const e = await h.exam(f);
    await h.query('UPDATE exams SET "shuffleQuestions"=true, "shuffleAnswers"=true WHERE "examId"=$1', [e.examId]);
    for (let i = 1; i <= 4; i++) {
      const q = await h.question(f, 'MULTIPLE_ANSWER');
      await h.query('INSERT INTO exam_questions ("examId","questionId",score,"orderIndex") VALUES ($1,$2,2,$3)', [e.examId, q.questionId, i]);
    }
    const first = await h.startAttempt(f, e);
    const second = await h.startAttempt(f, e);
    assert.equal(first.attemptId, second.attemptId);
    assert.deepEqual(first.questions.map(q => q.questionId), second.questions.map(q => q.questionId));
    assert.deepEqual(
      first.questions.map(q => q.options.map(o => o.optionId)),
      second.questions.map(q => q.options.map(o => o.optionId))
    );
  });
  it('ATTEMPT-13 handles concurrent start and submit requests safely', async () => {
    const e = await h.exam(f);
    const [a1, a2] = await Promise.all([h.startAttempt(f, e), h.startAttempt(f, e)]);
    assert.equal(a1.attemptId, a2.attemptId);
    assert.equal((await h.query('SELECT * FROM exam_attempts WHERE "examId"=$1', [e.examId])).rowCount, 1);
    await h.answer(f, e, a1);
    const outcomes = await Promise.allSettled([
      h.api('POST', `/exams/attempts/${a1.attemptId}/submit`, f.student, {}),
      h.api('POST', `/exams/attempts/${a1.attemptId}/submit`, f.student, {})
    ]);
    assert.equal(outcomes.filter(o => o.status === 'fulfilled').length, 1);
    const stored = await h.row('SELECT * FROM exam_attempts WHERE "attemptId"=$1', [a1.attemptId]);
    assert.equal(stored.status, 'GRADED');
    assert.equal(Number(stored.score), 10);
  });
  it('ATTEMPT-14 auto-submits expired attempts without a browser submit request', async () => {
    const e = await h.exam(f);
    const a = await h.startAttempt(f, e);
    await h.answer(f, e, a);
    await h.query('UPDATE exam_attempts SET "startedAt"=$1 WHERE "attemptId"=$2', [h.time(-40), a.attemptId]);
    const viewed = (await h.api('GET', `/exams/${e.examId}/my-result`, f.student)).data;
    assert.equal(viewed.status, 'AUTO_SUBMITTED');
    assert.equal(Number(viewed.score), 10);
    const stored = await h.row('SELECT status, score FROM exam_attempts WHERE "attemptId"=$1', [a.attemptId]);
    assert.equal(stored.status, 'AUTO_SUBMITTED');
    assert.equal(Number(stored.score), 10);
  });
  it('RESULT-04 supports multi-attempt history, blocks outsiders, and isolates attempt detail', async () => {
    const e = await h.exam(f, { resultMode: 'NO_VIEW' });
    await h.query('UPDATE exams SET "maxAttempts"=2 WHERE "examId"=$1', [e.examId]);
    const a1 = await h.startAttempt(f, e);
    await h.answer(f, e, a1, [e.question.options[1].optionId]);
    await h.api('POST', `/exams/attempts/${a1.attemptId}/submit`, f.student, {});
    const a2 = await h.startAttempt(f, e);
    await h.answer(f, e, a2, [e.question.options[0].optionId]);
    await h.api('POST', `/exams/attempts/${a2.attemptId}/submit`, f.student, {});
    await h.api('GET', `/exams/${e.examId}/my-result`, f.outsider, undefined, 403);
    const hidden = (await h.api('GET', `/exams/${e.examId}/my-result`, f.student)).data;
    assert.equal(hidden.attempts.length, 2);
    assert.ok(hidden.attempts.every(item => item.score === null));
    const studentDetailHidden = (await h.api('GET', `/exams/attempts/${a2.attemptId}`, f.student)).data;
    assert.equal(studentDetailHidden.canViewResult, false);
    assert.equal(studentDetailHidden.score, null);
    assert.equal(studentDetailHidden.questions, null);
    const teacherDetail = (await h.api('GET', `/exams/attempts/${a2.attemptId}`, f.teacher)).data;
    assert.equal(Number(teacherDetail.score), 10);
    assert.equal(teacherDetail.questions.length, 1);
    await h.api('GET', `/exams/attempts/${a2.attemptId}`, f.otherTeacher, undefined, 403);
    await h.api('GET', `/exams/attempts/${a2.attemptId}`, f.outsider, undefined, 403);
  });
});

describe('NOTIFY / STAT - per-user notifications and dashboard data', () => {
  it('NOTIFY-01 lists only own notifications and marks read persistently', async () => {
    const n = await h.row('INSERT INTO notifications (title,message,"createdBy") VALUES ($1,$2,$3) RETURNING *', ['Test notice', 'Notice body', f.teacher.userId]);
    await h.query('INSERT INTO notification_recipients ("notificationId","userId") VALUES ($1,$2)', [n.notificationId, f.student.userId]);
    const result = await h.api('GET', '/notifications', f.student);
    assert.equal(result.data.unreadCount, 1);
    assert.equal((await h.api('GET', '/notifications', f.outsider)).data.total, 0);
    await h.api('PATCH', `/notifications/${n.notificationId}/read`, f.outsider, {}, 404);
    await h.api('PATCH', `/notifications/${n.notificationId}/read`, f.student, {});
    assert.equal((await h.api('GET', '/notifications', f.student)).data.unreadCount, 0);
  });
  it('STAT-01 calculates exam statistics from submitted scores', async () => {
    const e = await h.exam(f), a = await h.startAttempt(f, e);
    await h.answer(f, e, a);
    await h.api('POST', `/exams/attempts/${a.attemptId}/submit`, f.student, {});
    const { data } = await h.api('GET', `/dashboard/exams/${e.examId}/statistics`, f.teacher);
    assert.equal(data.totalAttempts, 1);
    assert.equal(Number(data.averageScore), 10);
    assert.equal(data.passCount, 1);
  });
  it('STAT-02 prevents a different teacher reading exam statistics', async () => {
    const e = await h.exam(f);
    await h.api('GET', `/dashboard/exams/${e.examId}/statistics`, f.otherTeacher, undefined, 403);
  });
  it('STAT-03 teacher dashboard counts own classes only', async () => {
    const { data } = await h.api('GET', '/dashboard/statistics', f.teacher);
    assert.equal(data.totalClasses, 1);
    assert.equal(data.totalStudents, 1);
  });
  it('NOTIFY-02 requires authentication and refuses unknown recipient records', async () => {
    await h.api('GET', '/notifications', null, undefined, 401);
    await h.api('PATCH', `/notifications/${randomUUID()}/read`, f.student, {}, 404);
  });
});

describe('AN - admin, class and assignment handoff', () => {
  it('ADMIN-04 creates accounts with profiles and updates them without changing role or profile ID', async () => {
    const teacher = { email: 'NewTeacher@example.test', password: h.password, fullName: 'New Teacher',
      role: 'TEACHER', code: 'GV-NEW', faculty: 'CNTT', department: 'SE' };
    const created = (await h.api('POST', '/admin/users', f.admin, teacher, 201)).data;
    assert.equal(created.email, 'newteacher@example.test');
    assert.equal(created.teacherCode, 'GV-NEW');
    assert.equal(created.teacherFaculty, 'CNTT');
    assert.ok(created.teacherId);
    assert.ok(!('passwordHash' in created) && !('password' in created));
    const login = (await h.api('POST', '/auth/login', null, { identifier: 'GV-NEW', password: h.password })).data;
    const actor = { token: login.accessToken };
    assert.equal((await h.api('GET', '/auth/me', actor)).data.teacherId, created.teacherId);
    const added = (await h.api('POST', '/classes', actor, { className: 'First teacher class', classCode: 'FIRST-SE',
      subjectId: f.subject.subjectId, teacherId: created.teacherId }, 201)).data;
    assert.equal(added.teacherId, created.teacherId);
    await h.api('PATCH', `/admin/users/${created.userId}`, f.admin, { role: 'ADMIN' }, 400);
    await h.api('PATCH', `/admin/users/${created.userId}`, f.admin, { major: 'Invalid field' }, 400);
    const saved = (await h.api('PATCH', `/admin/users/${created.userId}`, f.admin, { code: 'GV-UPDATED', department: null })).data;
    assert.equal(saved.teacherId, created.teacherId);
    assert.equal(saved.teacherFaculty, 'CNTT');
    assert.equal(saved.department, null);
    assert.equal(saved.teacherCode, 'GV-UPDATED');

    const student = (await h.api('POST', '/admin/users', f.admin, { ...teacher, email: 'newstudent@example.test',
      role: 'STUDENT', code: 'SV-NEW', department: undefined, major: 'IT' }, 201)).data;
    assert.ok(student.studentId);
    assert.equal(student.major, 'IT');
    await h.api('PATCH', `/admin/users/${student.userId}`, f.admin, { fullName: 'Student Updated', major: null });
    const detail = (await h.api('GET', `/admin/users/${student.userId}`, f.admin)).data;
    assert.equal(detail.fullName, 'Student Updated');
    assert.equal(detail.studentId, student.studentId);
    assert.equal(detail.major, null);
  });

  it('ADMIN-05 rejects duplicate accounts and rolls back when profile creation fails', async () => {
    const body = { email: 'duplicate@example.test', password: h.password, fullName: 'Test duplicate',
      role: 'STUDENT', code: f.student.studentCode };
    await h.api('POST', '/admin/users', f.admin, body, 409);
    assert.equal(await h.row('SELECT email FROM users WHERE email=$1', [body.email]), undefined);
    await h.api('POST', '/admin/users', f.admin, { ...body, email: f.student.email.toUpperCase(), code: 'DIFFERENT' }, 409);
    const before = (await h.api('GET', `/admin/users/${f.outsider.userId}`, f.admin)).data;
    await h.api('PATCH', `/admin/users/${f.outsider.userId}`, f.admin, { fullName: 'Should roll back', code: f.student.studentCode }, 409);
    assert.equal((await h.api('GET', `/admin/users/${f.outsider.userId}`, f.admin)).data.fullName, before.fullName);
    await h.api('POST', '/admin/users', f.teacher, body, 403);
    await h.api('GET', `/admin/users/${f.student.userId}`, f.outsider, undefined, 403);
  });

  it('ADMIN-06 locking blocks active access, revokes refresh, and records one audit event', async () => {
    const login = (await h.api('POST', '/auth/login', null, { identifier: f.student.email, password: h.password })).data;
    const route = `/admin/users/${f.student.userId}/status`;
    await h.api('PATCH', route, f.admin, { status: 'LOCKED' });
    await h.api('PATCH', route, f.admin, { status: 'LOCKED' });
    await h.api('GET', '/auth/me', { token: login.accessToken }, undefined, 403);
    await h.api('POST', '/auth/refresh-token', null, { refreshToken: login.refreshToken }, 401);
    const logs = (await h.api('GET', '/admin/audit-logs?page=1&limit=10', f.admin)).data;
    assert.deepEqual(logs.map(log => [log.action, log.actorId, log.entityId]),
      [['USER_STATUS_LOCKED', f.admin.userId, f.student.userId]]);
    await h.api('GET', '/admin/audit-logs', f.teacher, undefined, 403);
    await h.api('PATCH', `/admin/users/${f.admin.userId}/status`, f.admin, { status: 'DISABLED' }, 409);
    await h.api('PATCH', route, f.admin, { status: 'ACTIVE' });
    await h.api('POST', '/auth/refresh-token', null, { refreshToken: login.refreshToken }, 401);
    await h.api('GET', '/auth/me', { token: login.accessToken }, undefined, 401);
    const fresh = (await h.api('POST', '/auth/login', null, { identifier: f.student.email, password: h.password })).data;
    await h.api('GET', '/auth/me', { token: fresh.accessToken });
  });

  it('ADMIN-07 dashboard returns database counts and excludes archived exams', async () => {
    await h.exam(f);
    await h.exam(f, { status: 'ARCHIVED' });
    const actual = (await h.api('GET', '/admin/dashboard', f.admin)).data;
    assert.deepEqual(actual, { totalStudents: 4, totalTeachers: 2, totalClasses: 2, totalSubjects: 1, totalExams: 1 });
    await h.api('GET', '/admin/dashboard', f.teacher, undefined, 403);
  });

  it('CLASS-11 concurrent joins produce one success and removal requires a teacher to restore access', async () => {
    const join = () => h.api('POST', '/classes/join', f.outsider, { inviteCode: f.classroom.inviteCode }, [200, 409]);
    const joined = await Promise.all([join(), join()]);
    assert.equal(joined.filter(result => result.success).length, 1);
    const classPath = `/classes/${f.classroom.classId}`;
    await h.api('DELETE', `${classPath}/students/${f.outsider.studentId}`, f.teacher);
    assert.equal((await join()).success, false);
    assert.equal((await h.api('POST', `${classPath}/students`, f.teacher, { studentIds: [f.outsider.studentId] })).data.added, 1);
    await h.api('GET', classPath, f.outsider);
  });

  it('SUBJECT-04 deactivates an unused subject and prevents creating new classes under it', async () => {
    const subject = (await h.api('POST', '/subjects', f.admin, { subjectCode: 'UNUSED', subjectName: 'Unused subject' }, 201)).data;
    await h.api('DELETE', `/subjects/${subject.subjectId}`, f.admin);
    assert.equal((await h.api('GET', `/subjects/${subject.subjectId}`, f.admin)).data.status, 'INACTIVE');
    const body = { classCode: 'NEW-SE', className: 'New SE Class', teacherId: f.teacher.teacherId, subjectId: subject.subjectId };
    await h.api('POST', '/classes', f.admin, body, 409);
    await h.api('POST', '/classes', f.admin, { ...body, subjectId: f.subject.subjectId, teacherId: randomUUID() }, 404);
  });

  it('CLASS-12 concurrent creates reject duplicate class and subject codes with a conflict', async () => {
    const classBody = { classCode: 'RACE-SE', className: 'New SE Class', teacherId: f.teacher.teacherId,
      subjectId: f.subject.subjectId };
    const subjectBody = { subjectCode: 'RACE-SUB', subjectName: 'New subject' };
    for (const [path, body] of [['/classes', classBody], ['/subjects', subjectBody]]) {
      const create = () => h.api('POST', path, f.admin, body, [201, 409]);
      const results = await Promise.all([create(), create()]);
      assert.equal(results.filter(result => result.success).length, 1);
    }
  });

  it('ASSIGN-13 validates schedule and honours multipart resubmission settings', async () => {
    const route = `/classes/${f.classroom.classId}/assignments`;
    await h.api('POST', route, f.teacher, { title: 'Invalid schedule', startTime: h.time(30), deadline: h.time(20) }, 400);
    await h.api('POST', route, f.teacher, { title: 'Bad datetime', deadline: 'bad' }, 400);
    const form = new FormData();
    form.append('title', 'Assignment via form');
    form.append('deadline', h.time(30));
    form.append('allowResubmission', 'true');
    const a = (await h.api('POST', route, f.teacher, form, 201)).data;
    assert.equal(a.allowResubmission, true);
    const list = (await h.api('GET', route, f.student)).data;
    assert.equal(list.find(item => item.assignmentId === a.assignmentId).submissionStatus, 'NOT_SUBMITTED');
    const path = `/assignments/${a.assignmentId}`;
    await h.api('PUT', path, f.teacher, { deadline: h.time(-10) }, 400);
    const fileUrl = 'https://example.test/assignment.pdf';
    await h.query('INSERT INTO assignment_attachments ("assignmentId", "fileName", "fileUrl") VALUES ($1, $2, $3)',
      [a.assignmentId, 'assignment.pdf', fileUrl]);
    const edited = (await h.api('PUT', path, f.teacher, { allowResubmission: false })).data;
    assert.equal(edited.fileUrl, fileUrl);
    assert.equal((await h.api('GET', path, f.student)).data.allowResubmission, false);
  });

  it('ASSIGN-14 concurrent first submissions cannot overwrite work when replacement is disabled', async () => {
    const a = await h.assignment(f);
    const route = `/assignments/${a.assignmentId}/submit`;
    const firstAttempts = await Promise.all(['Alpha', 'Beta'].map(content =>
      h.api('POST', route, f.student, { content }, [200, 403])));
    const accepted = firstAttempts.filter(result => result.success);
    assert.equal(accepted.length, 1);
    const saved = (await h.api('GET', `/assignments/${a.assignmentId}/my-submission`, f.student)).data;
    assert.equal(saved.content, accepted[0].data.content);
  });

  it('ASSIGN-15 resubmits into the same row, clears prior grade, and refuses replacement after deadline', async () => {
    const a = await h.assignment(f, { allowLate: true, allowResubmission: true });
    const route = `/assignments/${a.assignmentId}`;
    const first = (await h.api('POST', `${route}/submit`, f.student, { content: 'Original answer' })).data;
    const grade = `/assignments/submissions/${first.submissionId}/grade`;
    const marked = (await h.api('POST', grade, f.teacher, { score: 8, feedback: 'Previous result' })).data;
    assert.equal(marked.gradedBy, f.teacher.teacherId);
    await h.api('PUT', route, f.teacher, { maxScore: 7 }, 409);
    const revised = (await h.api('POST', `${route}/submit`, f.student, { content: 'Revised answer' })).data;
    assert.equal(revised.submissionId, first.submissionId);
    assert.equal(revised.content, 'Revised answer');
    assert.equal(revised.status, 'SUBMITTED');
    for (const key of ['score', 'feedback', 'gradedAt', 'gradedBy']) assert.equal(revised[key], null);
    await h.query('UPDATE assignments SET "deadline" = $1 WHERE "assignmentId" = $2', [h.time(-1), a.assignmentId]);
    await h.api('POST', `${route}/submit`, f.student, { content: 'Late replacement' }, 403);
  });

  it('ASSIGN-16 upload failure rolls back the submission and returns an actionable error', async () => {
    const a = await h.assignment(f);
    const route = `/assignments/${a.assignmentId}`;
    const form = new FormData();
    form.append('file', new Blob(['test file']), 'answer.txt');
    await h.api('POST', `${route}/submit`, f.student, form, 503);
    assert.equal((await h.api('GET', `${route}/my-submission`, f.student)).data, null);
    await h.api('POST', `${route}/submit`, f.student, { content: 'Recovery after failed upload' });
  });

  it('ASSIGN-17 after class reassignment only the current teacher manages existing assignments', async () => {
    const a = await h.assignment(f);
    const route = `/assignments/${a.assignmentId}`;
    const submitted = (await h.api('POST', `${route}/submit`, f.student, { content: 'Class transfer' })).data;
    const grade = `/assignments/submissions/${submitted.submissionId}/grade`;
    await h.api('PUT', `/classes/${f.classroom.classId}`, f.admin, { teacherId: f.otherTeacher.teacherId });
    await h.api('GET', `${route}/submissions`, f.teacher, undefined, 403);
    await h.api('POST', grade, f.teacher, { score: 9 }, 403);
    assert.equal((await h.api('GET', `${route}/submissions`, f.otherTeacher)).data.totalSubmissions, 1);
    const marked = (await h.api('POST', grade, f.otherTeacher, { score: 9 })).data;
    assert.equal(marked.gradedBy, f.otherTeacher.teacherId);
  });

  it('NOTIFY-03 owning teacher can announce to active class members only', async () => {
    const route = `/notifications/classes/${f.classroom.classId}`;
    const body = { title: 'Class notice', message: 'A class announcement' };
    await h.api('POST', route, f.student, body, 403);
    await h.api('POST', route, f.otherTeacher, body, 403);
    await h.api('POST', route, f.teacher, { title: '', message: 'Empty title' }, 400);
    await h.api('POST', `/classes/${f.classroom.classId}/students`, f.teacher, { studentIds: [f.outsider.studentId] });
    await h.api('POST', `/classes/${f.classroom.classId}/leave`, f.outsider);
    const sent = (await h.api('POST', `/notifications/classes/${f.classroom.classCode}`, f.teacher, body, 201)).data;
    assert.equal(sent.recipientCount, 1);
    assert.equal((await h.api('GET', '/notifications', f.student)).data.notifications[0].notificationId, sent.notificationId);
    assert.equal((await h.api('GET', '/notifications', f.outsider)).data.total, 0);
  });
});
