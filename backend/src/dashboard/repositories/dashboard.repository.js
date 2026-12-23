const db = require('../../config/database');

class DashboardRepository {
    async getExamStatistics(examId) {
        const res = await db.query(
            `SELECT 
                COUNT(*)::int AS "totalAttempts",
                COALESCE(MAX("score"), 0)::numeric(5,2) AS "highestScore",
                COALESCE(MIN("score"), 0)::numeric(5,2) AS "lowestScore",
                COALESCE(ROUND(AVG("score"), 2), 0)::numeric(5,2) AS "averageScore",
                COUNT(CASE WHEN "score">=5.0 THEN 1 END)::int AS "passCount",
                COUNT(CASE WHEN "score"<2.0 THEN 1 END)::int AS "range_0_2",
                COUNT(CASE WHEN "score">=2.0 AND "score"<4.0 THEN 1 END)::int AS "range_2_4",
                COUNT(CASE WHEN "score">=4.0 AND "score"<6.0 THEN 1 END)::int AS "range_4_6",
                COUNT(CASE WHEN "score">=6.0 AND "score"<8.0 THEN 1 END)::int AS "range_6_8",
                COUNT(CASE WHEN "score">=8.0 AND "score"<=10.0 THEN 1 END)::int AS "range_8_10"
             FROM exam_attempts
             WHERE "examId" = $1 AND "status" IN ('SUBMITTED', 'AUTO_SUBMITTED', 'GRADED')`,
            [examId]
        );
        return res.rows[0];
    }
    //sinh vien
    async getUpcommingDeadlines(studentId) {
        const res = await db.query(
            `SELECT a."assignmentId", a."title", a."deadline", c."className"
             FROM assignments a
             INNER JOIN classes c ON a."classId" = c."classId"
             INNER JOIN class_members cm ON c."classId" = cm."classId"
             WHERE cm."studentId" = $1 AND NOT EXISTS (
                 SELECT 1 FROM assignment_submissions s 
                 WHERE s."assignmentId" = a."assignmentId" AND s."studentId" = $1
             ) AND a."deadline" > CURRENT_TIMESTAMP
             ORDER BY a."deadline" ASC`,
            [studentId]
        );
        return res.rows;
    }
    async getUpcomingExams(studentId) {
        const res = await db.query(
            `SELECT e."examId", e."title", e."startTime", e."endTime", c."className"
            FROM exams e
            INNER JOIN classes c ON e."classId" = c."classId"
            INNER JOIN class_members cm ON c."classId" = cm."classId"
            WHERE cm."studentId" = $1 AND e."startTime" > CURRENT_TIMESTAMP
            ORDER BY e."startTime" ASC`,
            [studentId]
        );
        return res.rows;
    }
    async getTeacherStatistics(teacherId) {
        const res = await db.query(
            `SELECT COUNT(DISTINCT c."classId")::int AS "totalClasses",
                    COUNT(DISTINCT cm."studentId")::int AS "totalStudents",
                    COUNT(DISTINCT s."submissionId")::int AS "totalUnCheckedSubmissions",
                    COUNT(DISTINCT e."examId")::int AS "totalExams"
             FROM classes c
             LEFT JOIN class_members cm ON cm."classId" = c."classId" AND cm."status" = 'ACTIVE'
             LEFT JOIN assignments a ON c."classId" = a."classId"
             LEFT JOIN assignment_submissions s ON a."assignmentId" = s."assignmentId" AND s."status" IN ('SUBMITTED', 'LATE')
             LEFT JOIN exams e ON c."classId" = e."classId"
             WHERE c."teacherId" = $1`,
            [teacherId]
        );
        return res.rows[0];
    }
}
module.exports = new DashboardRepository();