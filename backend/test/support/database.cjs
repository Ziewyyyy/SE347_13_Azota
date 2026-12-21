const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFile, readdir } = require('node:fs/promises');
const path = require('node:path');
const { once } = require('node:events');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

// No dotenv: never inherit DATABASE_URL from the developer's application .env.
const schema = `azota_ci_${randomUUID().replaceAll('-', '')}`;
let adminPool, db, server, baseURL, passwordHash;
const password = 'Azota-test-only-123!';

async function start() {
  assert.ok(process.env.TEST_DATABASE_URL, 'Set TEST_DATABASE_URL to a dedicated azota_test database.');
  const url = new URL(process.env.TEST_DATABASE_URL);
  assert.match(url.pathname, /^\/azota_test(?:_[a-z0-9_]+)?$/i,
    'Refusing to run: test database name must be azota_test or azota_test_*.');
  adminPool = new Pool({ connectionString: url.href, connectionTimeoutMillis: 5000 });
  try {
    await adminPool.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public');
    await adminPool.query(`CREATE SCHEMA "${schema}"`);
    // Keep public tables out of search_path, even if the test DB already contains them.
    await adminPool.query(`CREATE FUNCTION "${schema}".uuid_generate_v4() RETURNS uuid
      LANGUAGE sql AS 'SELECT public.uuid_generate_v4()'`);
    url.searchParams.set('options', `-c search_path=${schema}`);
    process.env.DATABASE_URL = url.href;
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'azota-ci-access-only';
    process.env.REFRESH_SECRET = 'azota-ci-refresh-only';
    process.env.JWT_EXPIRES_IN = '15m';
    // These tests do not call external email or Cloudinary services.
    for (const key of ['EMAIL_USER', 'EMAIL_PASS', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
      delete process.env[key];
    }
    db = require('../../src/config/database');
    const migrationsDir = path.join(__dirname, '../../migrations');
    const migrations = (await readdir(migrationsDir)).filter(name => /^V\d+__.*\.sql$/.test(name))
      .sort((a, b) => Number(a.match(/^V(\d+)/)[1]) - Number(b.match(/^V(\d+)/)[1]));
    assert.ok(migrations.length, 'No versioned SQL migrations found.');
    for (const name of migrations) await db.query(await readFile(path.join(migrationsDir, name), 'utf8'));
    passwordHash = await bcrypt.hash(password, 4);
    const app = require('../../src/app');
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    baseURL = `http://127.0.0.1:${server.address().port}/api/v1`;
  } catch (error) {
    await stop();
    throw error;
  }
}

async function stop() {
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    server = null;
  }
  if (db) { await db.pool.end(); db = null; }
  if (adminPool) {
    try { await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); }
    finally { await adminPool.end(); adminPool = null; }
  }
}

async function query(sql, params) { return db.query(sql, params); }
async function row(sql, params) { return (await query(sql, params)).rows[0]; }
const time = minutes => new Date(Date.now() + minutes * 60_000).toISOString();

async function seed() {
  const tables = (await query('SELECT tablename FROM pg_tables WHERE schemaname = $1', [schema])).rows;
  await query(`TRUNCATE ${tables.map(t => `"${schema}"."${t.tablename}"`).join(', ')} CASCADE`);
  const f = {};
  for (const [name, role, status] of [
    ['admin', 'ADMIN', 'ACTIVE'], ['teacher', 'TEACHER', 'ACTIVE'], ['otherTeacher', 'TEACHER', 'ACTIVE'],
    ['student', 'STUDENT', 'ACTIVE'], ['outsider', 'STUDENT', 'ACTIVE'],
    ['locked', 'STUDENT', 'LOCKED'], ['disabled', 'STUDENT', 'DISABLED'],
  ]) {
    const user = await row(`INSERT INTO users ("email","passwordHash","fullName","role","status")
      VALUES ($1,$2,$3,$4,$5) RETURNING *`, [`${name}@example.test`, passwordHash, `Test ${name}`, role, status]);
    if (role === 'TEACHER') Object.assign(user, await row(`INSERT INTO teachers ("userId","teacherCode") VALUES ($1,$2) RETURNING *`, [user.userId, `GV-${name}`]));
    if (role === 'STUDENT') Object.assign(user, await row(`INSERT INTO students ("userId","studentCode") VALUES ($1,$2) RETURNING *`, [user.userId, `SV-${name}`]));
    user.token = require('../../src/utils/jwt.util').generateAccessToken({ userId: user.userId, email: user.email, role });
    f[name] = user;
  }
  f.subject = await row(`INSERT INTO subjects ("subjectCode","subjectName","credits") VALUES ('SE347','Test Web',3) RETURNING *`);
  for (const [name, teacher] of [['classroom', f.teacher], ['otherClass', f.otherTeacher]]) {
    f[name] = await row(`INSERT INTO classes ("classCode","className","subjectId","teacherId","inviteCode")
      VALUES ($1,$2,$3,$4,$5) RETURNING *`, [name, `Class ${name}`, f.subject.subjectId, teacher.teacherId, `JOIN-${name}`]);
    await query('INSERT INTO teacher_subjects ("teacherId","subjectId") VALUES ($1,$2)', [teacher.teacherId, f.subject.subjectId]);
  }
  await query('INSERT INTO class_members ("classId","studentId") VALUES ($1,$2),($3,$4)',
    [f.classroom.classId, f.student.studentId, f.otherClass.classId, f.outsider.studentId]);
  return f;
}

async function api(method, route, actor, body, expected = 200) {
  const headers = actor ? { Authorization: `Bearer ${actor.token}` } : {};
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  const response = await fetch(baseURL + route, {
    method, headers, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const json = await response.json();
  const allowedStatuses = Array.isArray(expected) ? expected : [expected];
  assert.ok(allowedStatuses.includes(response.status),
    `${method} ${route}: expected ${allowedStatuses.join(' or ')}, got ${response.status} ${JSON.stringify(json)}`);
  assert.equal(json.success, response.status < 400);
  return json;
}

async function assignment(f, overrides = {}) {
  return row(`INSERT INTO assignments ("classId","teacherId","title","startTime","deadline","maxScore","allowLateSubmission","allowResubmission")
    VALUES ($1,$2,'Business test assignment',$3,$4,10,$5,$6) RETURNING *, "allowLateSubmission" AS "allowLate"`,
  [f.classroom.classId, f.teacher.teacherId, overrides.startTime || time(-30), overrides.deadline || time(30), overrides.allowLate || false, overrides.allowResubmission || false]);
}

async function question(f, type = 'MULTIPLE_CHOICE') {
  const q = await row(`INSERT INTO questions ("teacherId","subjectId","type","content","difficulty")
    VALUES ($1,$2,$3,'Business test question','MEDIUM') RETURNING *`, [f.teacher.teacherId, f.subject.subjectId, type]);
  q.options = [];
  if (type !== 'ESSAY') {
    for (let i = 0; i < (type === 'MULTIPLE_ANSWER' ? 3 : 2); i++) {
      q.options.push(await row(`INSERT INTO question_options ("questionId","content","isCorrect","optionOrder") VALUES ($1,$2,$3,$4) RETURNING *`,
        [q.questionId, `Option ${i}`, type === 'MULTIPLE_ANSWER' ? i < 2 : i === 0, i]));
    }
  }
  return q;
}

async function exam(f, { type = 'MULTIPLE_CHOICE', status = 'PUBLISHED', resultMode = 'VIEW_IMMEDIATELY', startTime = time(-30), endTime = time(60) } = {}) {
  const q = await question(f, type);
  const e = await row(`INSERT INTO exams ("classId","teacherId","title","startTime","endTime","durationMinutes","maxAttempts","totalScore","status","resultMode")
    VALUES ($1,$2,'Business test exam',$3,$4,30,1,10,$5,$6) RETURNING *`,
  [f.classroom.classId, f.teacher.teacherId, startTime, endTime, status, resultMode]);
  await query('INSERT INTO exam_questions ("examId","questionId","score","orderIndex") VALUES ($1,$2,10,0)', [e.examId, q.questionId]);
  return { ...e, question: q };
}

async function startAttempt(f, e) { return (await api('POST', `/exams/${e.examId}/attempts`, f.student)).data; }
async function answer(f, e, attempt, selectedOptions = [e.question.options[0]?.optionId].filter(Boolean), essayAnswer) {
  return api('PATCH', `/exams/attempts/${attempt.attemptId}/answers`, f.student,
    { questionId: e.question.questionId, selectedOptions, essayAnswer });
}

module.exports = { start, stop, seed, api, query, row, assignment, question, exam, startAttempt, answer, time, password };
