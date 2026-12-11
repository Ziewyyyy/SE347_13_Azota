const examRepo = require('../repositories/exam.repository');
const classRepo = require('../../class/repositories/class.repository');
const questionRepo = require('../../question/repositories/question.repository');
const userRepo = require('../../auth/repositories/user.repository');
const { assertClassAccess } = require('../../utils/access.util');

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
    async assertAttemptOwner(attempt, currentUser) {
        const student = await classRepo.findStudentByUserId(currentUser.userId);
        if (!student || student.studentId !== attempt.studentId) {
            const error = new Error('Bạn không có quyền truy cập lượt làm bài này');
            error.statusCode = 403;
            throw error;
        }
    }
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

    //chuyen sang publish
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

    //Bai yhi theo lop
    async getExamsByClass(classId, currentUser) {
        const classRoom = await classRepo.findById(classId);
        if (!classRoom) {
            const error = new Error('Lớp học không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        await assertClassAccess(classRoom, currentUser);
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
        if (!exam || exam.status === 'DRAFT' || exam.status === 'ARCHIVED') {
            const error = new Error('Bài thi chưa sẵn sàng hoặc không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        let myAttemptsCount = 0;
        let activeAttempt = null;

        if (currentUser.role === 'STUDENT') {
            const student = await classRepo.findStudentByUserId(currentUser.userId);
            if (!student) {
                const error = new Error('Hồ sơ sinh viên không tồn tại');
                error.statusCode = 404;
                throw error;
            }
            const member = await classRepo.findMember(exam.classId, student.studentId);
            if (!member || member.status !== 'ACTIVE') {
                const error = new Error('Bạn không phải là thành viên hoạt động của lớp học này');
                error.statusCode = 403;
                throw error;
            }
            myAttemptsCount = await examRepo.countAttempts(examId, student.studentId);
            activeAttempt = await examRepo.findActiveAttempt(examId, student.studentId);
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
            resultMode: exam.resultMode,
            status: exam.status,
            myAttemptsCount,
            canAttempt: exam.status === 'PUBLISHED' && myAttemptsCount < exam.maxAttempts,
            activeAttemptId: activeAttempt ? activeAttempt.attemptId : null,
            serverTime: new Date()
        };
    }

    // tham gia thi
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

        const member = await classRepo.findMember(exam.classId, student.studentId);
        if (!member || member.status !== 'ACTIVE') {
            const error = new Error('Bạn không phải là thành viên hoạt động của lớp học này');
            error.statusCode = 403;
            throw error;
        }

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

        // Lam tiep bai thi dang dang do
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

        // Lay danh sach cau hoi (ko dap an)
        let questions = await examRepo.getExamQuestions(examId, false);
        // Tron cau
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

        const savedAnswers = await examRepo.getStudentAnswers(attempt.attemptId);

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

    //auto save
    async autoSaveAnswer(attemptId, { questionId, selectedOptions, essayAnswer }, currentUser) {
        const attempt = await examRepo.findAttemptById(attemptId);
        if (!attempt || attempt.status !== 'IN_PROGRESS') {
            const error = new Error('Lượt làm bài không tồn tại hoặc đã kết thúc');
            error.statusCode = 400;
            throw error;
        }

        await this.assertAttemptOwner(attempt, currentUser);
        const expiresAt = Math.min(new Date(attempt.startedAt).getTime() + attempt.durationMinutes * 60_000,
            new Date(attempt.examEndTime).getTime());
        if (Date.now() >= expiresAt) {
            const error = new Error('Đã hết thời gian lưu đáp án');
            error.statusCode = 403;
            throw error;
        }
        const question = (await examRepo.getExamQuestions(attempt.examId)).find(q => q.questionId === questionId);
        const selected = selectedOptions || [];
        if (!question || selected.some(id => !question.options.some(option => option.optionId === id)) ||
            new Set(selected).size !== selected.length ||
            (['MULTIPLE_CHOICE', 'TRUE_FALSE'].includes(question?.type) && selected.length > 1) ||
            (question?.type === 'ESSAY' && selected.length > 0)) {
            const error = new Error('Câu hỏi hoặc đáp án không hợp lệ với bài thi');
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

    async logTabSwitch(attemptId, currentUser) {
        const attempt = await examRepo.findAttemptById(attemptId);
        if (!attempt || attempt.status !== 'IN_PROGRESS') {
            return { recorded: false };
        }
        await this.assertAttemptOwner(attempt, currentUser);
        const updated = await examRepo.recordTabSwitch(attemptId);
        return { recorded: true, tabSwitchCount: updated.tabSwitchCount };
    }

    // Nop bai, tu so dap an va ra diem
    async submitExam(attemptId, { isAutoSubmit = false }, currentUser) {
        const attempt = await examRepo.findAttemptById(attemptId);
        if (!attempt) {
            const error = new Error('Lượt làm bài không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        if (currentUser.role === 'STUDENT') {
            const student = await classRepo.findStudentByUserId(currentUser.userId);
            if (!student || student.studentId !== attempt.studentId) {
                const error = new Error('Bạn không có quyền nộp lượt làm bài này');
                error.statusCode = 403;
                throw error;
            }
        }

        if (attempt.status !== 'IN_PROGRESS') {
            const error = new Error('Bài thi này đã được nộp trước đó');
            error.statusCode = 400;
            throw error;
        }

        const now = Date.now();
        const startedTime = new Date(attempt.startedAt).getTime();
        const durationDeadline = startedTime + attempt.durationMinutes * 60 * 1000;
        const examEndDeadline = new Date(attempt.examEndTime).getTime();
        const effectiveDeadline = Math.min(durationDeadline, examEndDeadline) + 30 * 1000;
        const isExpiredByServer = now > effectiveDeadline;
        const finalAutoSubmit = Boolean(isAutoSubmit || isExpiredByServer);

        const questionsWithAnswers = await examRepo.getExamQuestions(attempt.examId, true);
        const savedAnswers = await examRepo.getStudentAnswers(attemptId);
        const answerMap = new Map();
        savedAnswers.forEach(a => answerMap.set(a.questionId, a));

        let totalScore = 0;
        let hasEssay = false;
        let correctCount = 0;
        let objectiveCount = 0;
        const detailedQuestions = [];

        //Cham trac nghiem va tu luan
        for (const question of questionsWithAnswers) {
            const studentAns = answerMap.get(question.questionId);
            const questionScore = parseFloat(question.score) || 1.0;

            if (question.type === 'ESSAY') {
                hasEssay = true;
                detailedQuestions.push({
                    questionId: question.questionId,
                    type: question.type,
                    content: question.content,
                    score: questionScore,
                    earnedScore: null,
                    isCorrect: null,
                    essayAnswer: studentAns ? studentAns.essayAnswer : null
                });
                continue;
            }
            objectiveCount++;
            const correctOptions = question.options.filter(o => o.isCorrect === true).map(o => o.optionId);
            const selectedOptions = studentAns && Array.isArray(studentAns.selectedOptions) ? studentAns.selectedOptions : [];
            let isCorrect = false;
            let earnedScore = 0;
            if (studentAns) {
                if (question.type === 'MULTIPLE_CHOICE' || question.type === 'TRUE_FALSE') {
                    if (selectedOptions.length === 1 && correctOptions.includes(selectedOptions[0])) {
                        isCorrect = true;
                        earnedScore = questionScore;
                    }
                } else if (question.type === 'MULTIPLE_ANSWER') {
                    const isExactMatch = correctOptions.length === selectedOptions.length &&
                        correctOptions.every(id => selectedOptions.includes(id));
                    if (isExactMatch) {
                        isCorrect = true;
                        earnedScore = questionScore;
                    }
                }

                await examRepo.gradeObjectiveAnswer(attemptId, question.questionId, earnedScore, isCorrect);
            }

            if (isCorrect) ++correctCount;
            totalScore += earnedScore;

            detailedQuestions.push({
                questionId: question.questionId,
                type: question.type,
                content: question.content,
                score: questionScore,
                earnedScore,
                isCorrect,
                selectedOptions,
                options: question.options
            });
        }

        const maxExamScore = parseFloat(attempt.totalScore);
        if (!isNaN(maxExamScore) && totalScore > maxExamScore) {
            totalScore = maxExamScore;
        }

        // Xác định trạng thái cuối
        const finalStatus = finalAutoSubmit ? 'AUTO_SUBMITTED' : (hasEssay ? 'SUBMITTED' : 'GRADED');
        await examRepo.submitAttempt(attemptId, {
            score: totalScore,
            status: finalStatus
        });

        const showImmediately = attempt.resultMode === 'VIEW_IMMEDIATELY';
        return {
            attemptId,
            status: finalStatus,
            resultMode: attempt.resultMode,
            canViewResult: showImmediately,
            score: showImmediately ? totalScore : null,
            totalScore: attempt.totalScore,
            correctCount: showImmediately ? correctCount : null,
            objectiveCount,
            hasEssay,
            questions: showImmediately ? detailedQuestions : null,
            message: finalAutoSubmit
                ? 'Hết giờ làm bài. Bài thi đã được tự động nộp.'
                : 'Nộp bài thi thành công'
        };
    }

    //cham tu luan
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

        const question = (await examRepo.getExamQuestions(attempt.examId)).find(q => q.questionId === questionId);
        const numericScore = Number(score);
        if (!question || question.type !== 'ESSAY' || !Number.isFinite(numericScore) || numericScore < 0 || numericScore > Number(question.score) ||
            !['SUBMITTED', 'AUTO_SUBMITTED', 'GRADED'].includes(attempt.status)) {
            const error = new Error('Điểm tự luận, câu hỏi hoặc trạng thái bài làm không hợp lệ');
            error.statusCode = 400;
            throw error;
        }
        const answer = (await examRepo.getStudentAnswers(attemptId)).find(a => a.questionId === questionId);
        if (!answer) await examRepo.saveStudentAnswer({ attemptId, questionId });
        await examRepo.gradeEssayAnswer(attemptId, questionId, numericScore);
        const newTotalScore = await examRepo.recalculateAttemptTotalScore(attemptId);

        return {
            attemptId,
            score: newTotalScore,
            message: 'Đã cập nhật điểm tự luận thành công'
        };
    }

    async getAttempts(examId, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam) {
            const error = new Error('Bài thi không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        await assertClassAccess(exam, currentUser, true);
        return await examRepo.getAttemptsByExamId(examId);
    }

    async getMyExamResult(examId, currentUser) {
        const student = await classRepo.findStudentByUserId(currentUser.userId);
        if (!student) {
            const error = new Error('Hồ sơ sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        const exam = await examRepo.findById(examId);
        if (!exam || exam.status === 'ARCHIVED') {
            const error = new Error('Bài thi không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        const attempts = await examRepo.getAttemptsByExamId(examId);
        const myAttempt = attempts.find(
            a => a.studentId === student.studentId && ['SUBMITTED', 'AUTO_SUBMITTED', 'GRADED'].includes(a.status)
        );

        if (!myAttempt) {
            const error = new Error('Bạn chưa có lượt thi nào hoàn thành cho bài thi này');
            error.statusCode = 404;
            throw error;
        }

        const now = new Date();
        const isExamClosed = now >= new Date(exam.endTime) || exam.status === 'CLOSED';
        const canViewResult =
            exam.resultMode === 'VIEW_IMMEDIATELY' ||
            (exam.resultMode === 'VIEW_AFTER_CLOSE' && isExamClosed);

        if (!canViewResult) {
            return {
                attemptId: myAttempt.attemptId,
                examId: exam.examId,
                examTitle: exam.title,
                status: myAttempt.status,
                resultMode: exam.resultMode,
                canViewResult: false,
                score: null,
                totalScore: exam.totalScore,
                startedAt: myAttempt.startedAt,
                submittedAt: myAttempt.submittedAt,
                questions: null,
                message: exam.resultMode === 'NO_VIEW'
                    ? 'Bài thi chưa công bố kết quả hoặc không cho phép xem lại'
                    : 'Kết quả sẽ được mở sau khi kỳ thi kết thúc'
            };
        }

        const questionsWithAnswers = await examRepo.getExamQuestions(examId, true);
        const studentAnswers = await examRepo.getStudentAnswers(myAttempt.attemptId);
        const answerMap = new Map();
        studentAnswers.forEach(a => answerMap.set(a.questionId, a));

        const detailedQuestions = questionsWithAnswers.map(q => {
            const studentAns = answerMap.get(q.questionId);
            return {
                questionId: q.questionId,
                type: q.type,
                content: q.content,
                score: q.score,
                earnedScore: studentAns ? studentAns.score : 0,
                isCorrect: studentAns ? studentAns.isCorrect : false,
                selectedOptions: studentAns ? studentAns.selectedOptions : [],
                essayAnswer: studentAns ? studentAns.essayAnswer : null,
                options: q.options
            };
        });

        return {
            attemptId: myAttempt.attemptId,
            examId: exam.examId,
            examTitle: exam.title,
            status: myAttempt.status,
            resultMode: exam.resultMode,
            canViewResult: true,
            score: myAttempt.score,
            totalScore: exam.totalScore,
            startedAt: myAttempt.startedAt,
            submittedAt: myAttempt.submittedAt,
            questions: detailedQuestions
        };
    }
    async updateExam(examId, data, currentUser) {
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

        return await examRepo.updateExam(examId, data);
    }
    async deleteExam(examId, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam) {
            const error = new Error('Bài thi không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        if (currentUser.role === 'TEACHER') {
            const teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== exam.teacherId) {
                const error = new Error('Bạn không có quyền xóa bài thi này');
                error.statusCode = 403;
                throw error;
            }
        }

        return await examRepo.deleteExam(examId);
    }
}

module.exports = new ExamService();
