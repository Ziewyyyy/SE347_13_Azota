const db = require('../../config/database');

async function updateProfile(user, changes, client) {
    const { userId, role } = user;
    await client.query(
        `UPDATE users SET "email" = COALESCE($2, "email"), "fullName" = COALESCE($3, "fullName"),
         "updatedAt" = CURRENT_TIMESTAMP WHERE "userId" = $1`,
        [userId, changes.email, changes.fullName]
    );
    const profileChanges = ['code', 'faculty', 'major', 'department'].some(key => key in changes);
    if (!profileChanges) return;

    if (role === 'STUDENT') {
        await client.query(
            `INSERT INTO students ("userId", "studentCode", "faculty", "major") VALUES ($1, $2, $3, $4)
             ON CONFLICT ("userId") DO UPDATE SET
             "studentCode" = EXCLUDED."studentCode", "faculty" = EXCLUDED."faculty", "major" = EXCLUDED."major"`,
            [userId, 'code' in changes ? changes.code : user.studentCode,
                'faculty' in changes ? changes.faculty : user.studentFaculty,
                'major' in changes ? changes.major : user.major]
        );
    } else if (role === 'TEACHER') {
        await client.query(
            `INSERT INTO teachers ("userId", "teacherCode", "faculty", "department") VALUES ($1, $2, $3, $4)
             ON CONFLICT ("userId") DO UPDATE SET
             "teacherCode" = EXCLUDED."teacherCode", "faculty" = EXCLUDED."faculty", "department" = EXCLUDED."department"`,
            [userId, 'code' in changes ? changes.code : user.teacherCode,
                'faculty' in changes ? changes.faculty : user.teacherFaculty,
                'department' in changes ? changes.department : user.department]
        );
    }
}

async function getDashboard() {
    const { rows: [counts] } = await db.query(
        `SELECT
           (SELECT COUNT(*)::int FROM users WHERE "role" = 'STUDENT') AS "totalStudents",
           (SELECT COUNT(*)::int FROM users WHERE "role" = 'TEACHER') AS "totalTeachers",
           (SELECT COUNT(*)::int FROM classes) AS "totalClasses",
           (SELECT COUNT(*)::int FROM subjects) AS "totalSubjects",
           (SELECT COUNT(*)::int FROM exams WHERE "status" <> 'ARCHIVED') AS "totalExams"`
    );
    return counts;
}

async function recordUserAction(actorId, action, userId, client) {
    await client.query(
        'INSERT INTO audit_logs ("userId", "action", "entityType", "entityId") VALUES ($1, $2, $3, $4)',
        [actorId, action, 'USER', userId]
    );
}

async function listAuditLogs({ page, limit }) {
    const { rows } = await db.query(
        `SELECT al."auditLogId", al."userId" AS "actorId", u."fullName" AS "actorName",
                al."action", al."entityType", al."entityId", al."createdAt"
         FROM audit_logs al JOIN users u ON u."userId" = al."userId"
         ORDER BY al."createdAt" DESC, al."auditLogId" DESC LIMIT $1 OFFSET $2`,
        [limit, (page - 1) * limit]
    );
    return rows;
}

module.exports = { updateProfile, getDashboard, recordUserAction, listAuditLogs };
