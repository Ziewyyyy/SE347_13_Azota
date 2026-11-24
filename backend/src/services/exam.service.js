const examRepo = require('../repositories/exam.respository');
const classRepo = require('../repositories/class.respository');
const questionRepo = require('../repositories/question.respository');

// Thuật toán xáo trộn Fisher-Yates
function shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

class ExamService {
    // 1. Tạo bài thi mới (Giảng viên)
    async createExam(classId, data, currentUser) {
        const classRoom = await classRepo.findById(classId);
        if (!classRoom) {
            const error = new Error('Lớp học không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        let teacherId;
        if (currentUser.role === 'TEACHER') {
            const teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== classRoom.teacherId) {
                const error = new Error('Bạn không có quyền tạo bài thi cho lớp học này');
                error.statusCode = 403;
                throw error;
            }
            teacherId = teacher.teacherId;
        } else {
            teacherId = classRoom.teacherId;
        }

        const startTime = new Date(data.startTime);
        const endTime = new Date(data.endTime);
        if (endTime <= startTime) {
            const error = new Error('Thời gian kết thúc phải lớn hơn thời gian bắt đầu bài thi');
            error.statusCode = 400;
            throw error;
        }

        return await examRepo.create({
            classId: classRoom.classId,
            teacherId,
            title: data.title,
            description: data.description,
            startTime,
            endTime,
            durationMinutes: data.durationMinutes,
            maxAttempts: data.maxAttempts,
            totalScore: data.totalScore,
            shuffleQuestions: data.shuffleQuestions,
            shuffleAnswers: data.shuffleAnswers,
            resultMode: data.resultMode
        });
    }

    // 2. Thêm câu hỏi vào đề thi
    async addQuestionsToExam(examId, questions, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam) {
            const error = new Error('Bài thi không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        if (currentUser.role === 'TEACHER') {
            const teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== exam.teacherId) {
                const error = new Error('Bạn không có quyền chỉnh sửa bài thi này');
                error.statusCode = 403;
                throw error;
            }
        }

        return await examRepo.addQuestionsToExam(exam.examId, questions);
    }

    // 3. Xuất bản bài thi (DRAFT -> PUBLISHED)
    async publishExam(examId, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam) {
            const error = new Error('Bài thi không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        if (currentUser.role === 'TEACHER') {
            const teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== exam.teacherId) {
                const error = new Error('Bạn không có quyền xuất bản bài thi này');
                error.statusCode = 403;
                throw error;
            }
        }

        const questions = await examRepo.getExamQuestions(examId);
        if (!questions || questions.length === 0) {
            const error = new Error('Bài thi chưa có câu hỏi nào, không thể xuất bản');
            error.statusCode = 400;
            throw error;
        }

        return await examRepo.updateStatus(examId, 'PUBLISHED');
    }

    // 4. Danh sách bài thi theo lớp
    async getExamsByClass(classId, currentUser) {
        const classRoom = await classRepo.findById(classId);
        if (!classRoom) {
            const error = new Error('Lớp học không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        if (currentUser.role === 'STUDENT') {
            const student = await classRepo.findStudentByUserId(currentUser.userId);
            if (!student) {
                const error = new Error('Hồ sơ sinh viên không tồn tại');
                error.statusCode = 404;
                throw error;
            }
            return await examRepo.findByClassId(classRoom.classId, { studentId: student.studentId });
        }

        return await examRepo.findByClassId(classRoom.classId);
    }

    // 5. Sinh viên xem thông tin giới thiệu bài thi (Intro)
    async getExamIntro(examId, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam || exam.status === 'DRAFT') {
            const error = new Error('Bài thi chưa sẵn sàng hoặc không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        let myAttemptsCount = 0;
        let activeAttempt = null;

        if (currentUser.role === 'STUDENT') {
            const student = await classRepo.findStudentByUserId(currentUser.userId);
            if (student) {
                myAttemptsCount = await examRepo.countAttempts(examId, student.studentId);
                activeAttempt = await examRepo.findActiveAttempt(examId, student.studentId);
            }
        }

        return {
            examId: exam.examId,
            title: exam.title,
            description: exam.description,
            startTime: exam.startTime,
            endTime: exam.endTime,
            durationMinutes: exam.durationMinutes,
            maxAttempts: exam.maxAttempts,
            totalScore: exam.totalScore,
            myAttemptsCount,
            canAttempt: myAttemptsCount < exam.maxAttempts,
            activeAttemptId: activeAttempt ? activeAttempt.attemptId : null,
            serverTime: new Date()
        };
    }

    // 6. BẮT ĐẦU LÀM BÀI THI (Tạo ExamAttempt, bảo mật giấu đáp án, shuffle)
    async startAttempt(examId, currentUser) {
        const student = await classRepo.findStudentByUserId(currentUser.userId);
        if (!student) {
            const error = new Error('Hồ sơ sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        const exam = await examRepo.findById(examId);
        if (!exam || exam.status !== 'PUBLISHED') {
            const error = new Error('Bài thi chưa được mở hoặc đã đóng');
            error.statusCode = 403;
            throw error;
        }

        // Kiểm tra thành viên lớp
        const member = await classRepo.findMember(exam.classId, student.studentId);
        if (!member || member.status !== 'ACTIVE') {
            const error = new Error('Bạn không phải là thành viên hoạt động của lớp học này');
            error.statusCode = 403;
            throw error;
        }

        // Kiểm tra khung giờ thi
        const now = new Date();
        if (now < new Date(exam.startTime)) {
            const error = new Error('Chưa đến thời gian bắt đầu làm bài thi');
            error.statusCode = 403;
            throw error;
        }
        if (now > new Date(exam.endTime)) {
            const error = new Error('Kỳ thi đã kết thúc thời gian mở');
            error.statusCode = 403;
            throw error;
        }

        // Nếu đã có lượt thi đang làm dở (IN_PROGRESS), tiếp tục lượt thi đó
        let attempt = await examRepo.findActiveAttempt(examId, student.studentId);
        if (!attempt) {
            // Kiểm tra số lượt thi đã làm
            const count = await examRepo.countAttempts(examId, student.studentId);
            if (count >= exam.maxAttempts) {
                const error = new Error(`Bạn đã sử dụng hết số lượt làm bài cho phép (${exam.maxAttempts} lượt)`);
                error.statusCode = 403;
                throw error;
            }
            attempt = await examRepo.createAttempt({ examId, studentId: student.studentId });
        }

        // Lấy danh sách câu hỏi (KHÔNG CHỨA isCorrect)
        let questions = await examRepo.getExamQuestions(examId, false);

        // Xáo trộn câu hỏi nếu đề thi bật shuffleQuestions
        if (exam.shuffleQuestions) {
            questions = shuffleArray(questions);
        }

        // Xáo trộn đáp án nếu đề thi bật shuffleAnswers
        if (exam.shuffleAnswers) {
            questions.forEach(q => {
                if (q.options && q.options.length > 0) {
                    q.options = shuffleArray(q.options);
                }
            });
        }

        // Lấy các đáp án đã auto-save trước đó (nếu SV reload lại trang)
        const savedAnswers = await examRepo.getStudentAnswers(attempt.attemptId);

        // Tính thời điểm hết hạn chính xác phía Server
        const startedTime = new Date(attempt.startedAt).getTime();
        const durationMs = exam.durationMinutes * 60 * 1000;
        const examEndTime = new Date(exam.endTime).getTime();
        const expiresAt = new Date(Math.min(startedTime + durationMs, examEndTime));

        return {
            attemptId: attempt.attemptId,
            examId: exam.examId,
            examTitle: exam.title,
            durationMinutes: exam.durationMinutes,
            startedAt: attempt.startedAt,
            expiresAt,
            serverTime: new Date(),
            questions,
            savedAnswers
        };
    }

    // 7. AUTO-SAVE ĐÁP ÁN THEO THỜI GIAN THỰC
    async autoSaveAnswer(attemptId, { questionId, selectedOptions, essayAnswer }, currentUser) {
        const attempt = await examRepo.findAttemptById(attemptId);
        if (!attempt || attempt.status !== 'IN_PROGRESS') {
            const error = new Error('Lượt làm bài không tồn tại hoặc đã kết thúc');
            error.statusCode = 400;
            throw error;
        }

        return await examRepo.saveStudentAnswer({
            attemptId,
            questionId,
            selectedOptions,
            essayAnswer
        });
    }

    // 8. GHI NHẬN CHUYỂN TAB (ANTI-CHEAT)
    async logTabSwitch(attemptId) {
        const attempt = await examRepo.findAttemptById(attemptId);
        if (!attempt || attempt.status !== 'IN_PROGRESS') {
            return { recorded: false };
        }
        const updated = await examRepo.recordTabSwitch(attemptId);
        return { recorded: true, tabSwitchCount: updated.tabSwitchCount };
    }

    // 9. NỘP BÀI & CHẤM ĐIỂM TỰ ĐỘNG (AUTO-GRADE)
    async submitExam(attemptId, { isAutoSubmit = false }, currentUser) {
        const attempt = await examRepo.findAttemptById(attemptId);
        if (!attempt) {
            const error = new Error('Lượt làm bài không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        if (attempt.status !== 'IN_PROGRESS') {
            const error = new Error('Bài thi này đã được nộp trước đó');
            error.statusCode = 400;
            throw error;
        }

        // Lấy toàn bộ câu hỏi của đề (kèm đáp án đúng isCorrect)
        const questionsWithAnswers = await examRepo.getExamQuestions(attempt.examId, true);
        const savedAnswers = await examRepo.getStudentAnswers(attemptId);
        const answerMap = new Map();
        savedAnswers.forEach(a => answerMap.set(a.questionId, a));

        let totalScore = 0;
        let hasEssay = false;

        // Thuật toán chấm trắc nghiệm tự động
        for (const question of questionsWithAnswers) {
            const studentAns = answerMap.get(question.questionId);
            const questionScore = parseFloat(question.score) || 1.0;

            if (question.type === 'ESSAY') {
                hasEssay = true;
                continue; // Chờ giảng viên chấm thủ công
            }

            if (!studentAns) continue;

            const correctOptions = question.options.filter(o => o.isCorrect === true).map(o => o.optionId);
            const selectedOptions = Array.isArray(studentAns.selectedOptions) ? studentAns.selectedOptions : [];

            let isCorrect = false;
            let earnedScore = 0;

            if (question.type === 'MULTIPLE_CHOICE' || question.type === 'TRUE_FALSE') {
                if (selectedOptions.length === 1 && correctOptions.includes(selectedOptions[0])) {
                    isCorrect = true;
                    earnedScore = questionScore;
                }
            } else if (question.type === 'MULTIPLE_ANSWER') {
                // Chọn đúng tất cả và không chọn thừa
                const isExactMatch = correctOptions.length === selectedOptions.length &&
                    correctOptions.every(id => selectedOptions.includes(id));
                if (isExactMatch) {
                    isCorrect = true;
                    earnedScore = questionScore;
                }
            }

            totalScore += earnedScore;

            // Cập nhật điểm cho câu này trong bảng student_answers
            await examRepo.gradeEssayAnswer(attemptId, question.questionId, earnedScore);
        }

        // Xác định trạng thái cuối
        const finalStatus = isAutoSubmit ? 'AUTO_SUBMITTED' : (hasEssay ? 'SUBMITTED' : 'GRADED');
        await examRepo.submitAttempt(attemptId, {
            score: totalScore,
            status: finalStatus
        });

        const showResult = attempt.resultMode === 'VIEW_IMMEDIATELY';
        return {
            attemptId,
            status: finalStatus,
            score: showResult ? totalScore : null,
            totalScore: attempt.totalScore,
            hasEssay,
            message: isAutoSubmit ? 'Hết giờ làm bài. Bài thi đã được tự động nộp.' : 'Nộp bài thi thành công'
        };
    }

    // 10. Giảng viên chấm câu tự luận
    async gradeEssay(attemptId, { questionId, score }, currentUser) {
        const attempt = await examRepo.findAttemptById(attemptId);
        if (!attempt) {
            const error = new Error('Lượt làm bài không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        if (currentUser.role === 'TEACHER') {
            const teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== attempt.teacherId) {
                const error = new Error('Bạn không có quyền chấm bài thi này');
                error.statusCode = 403;
                throw error;
            }
        }

        await examRepo.gradeEssayAnswer(attemptId, questionId, parseFloat(score));
        const newTotalScore = await examRepo.recalculateAttemptTotalScore(attemptId);

        return {
            attemptId,
            score: newTotalScore,
            message: 'Đã cập nhật điểm tự luận thành công'
        };
    }

    // 11. Giảng viên xem danh sách các lượt làm bài của sinh viên
    async getAttempts(examId, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam) {
            const error = new Error('Bài thi không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        return await examRepo.getAttemptsByExamId(examId);
    }
}

module.exports = new ExamService();
