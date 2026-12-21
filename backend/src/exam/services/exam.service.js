const crypto = require('node:crypto');
const examRepo = require('../repositories/exam.repository');
const classRepo = require('../../class/repositories/class.repository');
const questionRepo = require('../../question/repositories/question.repository');
const { assertClassAccess } = require('../../utils/access.util');

function createSeededRandom(seed) {
    const hash = crypto.createHash('sha256').update(String(seed)).digest();
    let state = hash.readUInt32BE(0) || 1;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffleArraySeeded(array, seed) {
    const shuffled = [...array];
    const nextRand = createSeededRandom(seed);
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(nextRand() * (i + 1));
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
        return student;
    }

    _canViewExamResult(examLike) {
        const now = new Date();
        const endTime = examLike.examEndTime || examLike.endTime;
        const examStatus = examLike.examStatus || examLike.status;
        const isExamClosed = now >= new Date(endTime) || examStatus === 'CLOSED';
        return examLike.resultMode === 'VIEW_IMMEDIATELY' ||
            (examLike.resultMode === 'VIEW_AFTER_CLOSE' && isExamClosed);
    }

    async _gradeAndFinalizeAttempt(attempt, { isAutoSubmit = false, graceSeconds = 30 }, client) {
        const now = Date.now();
        const startedTime = new Date(attempt.startedAt).getTime();
        const durationDeadline = startedTime + attempt.durationMinutes * 60 * 1000;
        const examEndDeadline = new Date(attempt.examEndTime).getTime();
        const effectiveDeadline = Math.min(durationDeadline, examEndDeadline) + graceSeconds * 1000;
        const isExpiredByServer = now > effectiveDeadline;
        const finalAutoSubmit = Boolean(isAutoSubmit || isExpiredByServer);

        const questionsWithAnswers = await examRepo.getExamQuestions(attempt.examId, true);
        const savedAnswers = await examRepo.getStudentAnswers(attempt.attemptId);
        const answerMap = new Map();
        savedAnswers.forEach(a => answerMap.set(a.questionId, a));

        let totalScore = 0;
        let hasEssay = false;
        let correctCount = 0;
        let objectiveCount = 0;
        const detailedQuestions = [];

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

                await examRepo.gradeObjectiveAnswer(attempt.attemptId, question.questionId, earnedScore, isCorrect, client);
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
        if (!Number.isNaN(maxExamScore) && totalScore > maxExamScore) {
            totalScore = maxExamScore;
        }

        const finalStatus = finalAutoSubmit ? 'AUTO_SUBMITTED' : (hasEssay ? 'SUBMITTED' : 'GRADED');
        await examRepo.submitAttempt(attempt.attemptId, {
            score: totalScore,
            status: finalStatus
        }, client);

        return {
            attemptId: attempt.attemptId,
            status: finalStatus,
            finalAutoSubmit,
            totalScore,
            correctCount,
            objectiveCount,
            hasEssay,
            detailedQuestions
        };
    }

    async autoSubmitExpiredAttempts({ examId, attemptId, graceSeconds = 0 } = {}) {
        const expiredIds = await examRepo.findExpiredInProgressAttempts({ examId, attemptId, graceSeconds });
        let finalizedCount = 0;

        for (const expiredId of expiredIds) {
            const finalized = await examRepo.runAttemptTransaction(expiredId, async (attempt, client) => {
                if (!attempt || attempt.status !== 'IN_PROGRESS') {
                    return null;
                }
                return this._gradeAndFinalizeAttempt(attempt, { isAutoSubmit: true, graceSeconds }, client);
            });
            if (finalized) {
                finalizedCount++;
            }
        }

        return finalizedCount;
    }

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
        if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime()) || endTime <= startTime) {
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

    async addQuestionsToExam(examId, questions, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam || exam.status === 'ARCHIVED') {
            const error = new Error('Bài thi không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        let teacher = null;
        if (currentUser.role === 'TEACHER') {
            teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== exam.teacherId) {
                const error = new Error('Bạn không có quyền chỉnh sửa bài thi này');
                error.statusCode = 403;
                throw error;
            }
        }

        if (exam.status === 'CLOSED') {
            const error = new Error('Bài thi đã đóng, không thể thay đổi danh sách câu hỏi');
            error.statusCode = 400;
            throw error;
        }

        const existingAttempts = await examRepo.countAllAttemptsByExamId(examId);
        if (existingAttempts > 0) {
            const error = new Error('Bài thi đã có lượt làm bài, không thể thay đổi câu hỏi');
            error.statusCode = 409;
            throw error;
        }

        const questionIds = [...new Set(questions.map(q => q.questionId))];
        const foundQuestions = await examRepo.findQuestionsByIds(questionIds);
        if (foundQuestions.length !== questionIds.length) {
            const error = new Error('Một hoặc nhiều câu hỏi không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        for (const found of foundQuestions) {
            if (found.status !== 'ACTIVE') {
                const error = new Error('Không thể thêm câu hỏi đã bị vô hiệu hóa vào đề thi');
                error.statusCode = 400;
                throw error;
            }
            if (teacher && found.teacherId !== teacher.teacherId) {
                const error = new Error('Bạn không có quyền sử dụng câu hỏi của giảng viên khác');
                error.statusCode = 403;
                throw error;
            }
        }

        return await examRepo.addQuestionsToExam(exam.examId, questions);
    }

    async publishExam(examId, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam || exam.status === 'ARCHIVED') {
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

        if (exam.status !== 'DRAFT') {
            const error = new Error('Chỉ có thể xuất bản bài thi đang ở trạng thái nháp');
            error.statusCode = 400;
            throw error;
        }

        const questions = await examRepo.getExamQuestions(examId);
        if (!questions || questions.length === 0) {
            const error = new Error('Bài thi chưa có câu hỏi nào, không thể xuất bản');
            error.statusCode = 400;
            throw error;
        }

        return await examRepo.updateStatus(examId, 'PUBLISHED');
    }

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

    async getExamIntro(examId, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam || exam.status === 'ARCHIVED' || (currentUser.role === 'STUDENT' && exam.status === 'DRAFT')) {
            const error = new Error('Bài thi chưa sẵn sàng hoặc không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        await assertClassAccess(exam, currentUser);
        await this.autoSubmitExpiredAttempts({ examId });

        let myAttemptsCount = 0;
        let activeAttempt = null;

        if (currentUser.role === 'STUDENT') {
            const student = await classRepo.findStudentByUserId(currentUser.userId);
            if (!student) {
                const error = new Error('Hồ sơ sinh viên không tồn tại');
                error.statusCode = 404;
                throw error;
            }
            myAttemptsCount = await examRepo.countAttempts(examId, student.studentId);
            activeAttempt = await examRepo.findActiveAttempt(examId, student.studentId);
        }

        const now = new Date();
        const isWithinTimeWindow = now >= new Date(exam.startTime) && now <= new Date(exam.endTime);
        const canAttempt = exam.status === 'PUBLISHED' &&
            isWithinTimeWindow &&
            (Boolean(activeAttempt) || myAttemptsCount < exam.maxAttempts);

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
            canAttempt,
            activeAttemptId: activeAttempt ? activeAttempt.attemptId : null,
            serverTime: now
        };
    }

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

        await this.autoSubmitExpiredAttempts({ examId });

        const { attempt } = await examRepo.findOrCreateActiveAttempt({
            examId,
            studentId: student.studentId,
            maxAttempts: exam.maxAttempts
        });

        let questions = await examRepo.getExamQuestions(examId, false);
        if (exam.shuffleQuestions) {
            questions = shuffleArraySeeded(questions, attempt.attemptId);
        }

        if (exam.shuffleAnswers) {
            questions.forEach(q => {
                if (q.options && q.options.length > 0) {
                    q.options = shuffleArraySeeded(q.options, `${attempt.attemptId}:${q.questionId}`);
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

    async autoSaveAnswer(attemptId, { questionId, selectedOptions, essayAnswer }, currentUser) {
        const attempt = await examRepo.findAttemptById(attemptId);
        if (!attempt) {
            const error = new Error('Lượt làm bài không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        await this.assertAttemptOwner(attempt, currentUser);

        if (attempt.status !== 'IN_PROGRESS') {
            const error = new Error('Lượt làm bài đã kết thúc');
            error.statusCode = 400;
            throw error;
        }

        const expiresAt = Math.min(
            new Date(attempt.startedAt).getTime() + attempt.durationMinutes * 60_000,
            new Date(attempt.examEndTime).getTime()
        );
        if (Date.now() >= expiresAt) {
            const error = new Error('Đã hết thời gian lưu đáp án');
            error.statusCode = 403;
            throw error;
        }

        const question = (await examRepo.getExamQuestions(attempt.examId)).find(q => q.questionId === questionId);
        const selected = selectedOptions || [];
        if (
            !question ||
            selected.some(id => !question.options.some(option => option.optionId === id)) ||
            new Set(selected).size !== selected.length ||
            (['MULTIPLE_CHOICE', 'TRUE_FALSE'].includes(question.type) && selected.length > 1) ||
            (question.type === 'ESSAY' && selected.length > 0)
        ) {
            const error = new Error('Câu hỏi hoặc đáp án không hợp lệ với bài thi');
            error.statusCode = 400;
            throw error;
        }

        return await examRepo.saveStudentAnswer({
            attemptId,
            questionId,
            selectedOptions: selected,
            essayAnswer
        });
    }

    async logTabSwitch(attemptId, currentUser) {
        const attempt = await examRepo.findAttemptById(attemptId);
        if (!attempt) {
            return { recorded: false };
        }
        await this.assertAttemptOwner(attempt, currentUser);
        if (attempt.status !== 'IN_PROGRESS') {
            return { recorded: false };
        }
        const updated = await examRepo.recordTabSwitch(attemptId);
        return { recorded: true, tabSwitchCount: updated.tabSwitchCount };
    }

    async submitExam(attemptId, { isAutoSubmit = false }, currentUser) {
        return await examRepo.runAttemptTransaction(attemptId, async (attempt, client) => {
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

            const graded = await this._gradeAndFinalizeAttempt(attempt, { isAutoSubmit, graceSeconds: 30 }, client);
            const showImmediately = attempt.resultMode === 'VIEW_IMMEDIATELY';

            return {
                attemptId,
                status: graded.status,
                resultMode: attempt.resultMode,
                canViewResult: showImmediately,
                score: showImmediately ? graded.totalScore : null,
                totalScore: attempt.totalScore,
                correctCount: showImmediately ? graded.correctCount : null,
                objectiveCount: graded.objectiveCount,
                hasEssay: graded.hasEssay,
                questions: showImmediately ? graded.detailedQuestions : null,
                message: graded.finalAutoSubmit
                    ? 'Hết giờ làm bài. Bài thi đã được tự động nộp.'
                    : 'Nộp bài thi thành công'
            };
        });
    }

    async gradeEssay(attemptId, { questionId, score }, currentUser) {
        await this.autoSubmitExpiredAttempts({ attemptId });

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
        if (
            !question ||
            question.type !== 'ESSAY' ||
            !Number.isFinite(numericScore) ||
            numericScore < 0 ||
            numericScore > Number(question.score) ||
            !['SUBMITTED', 'AUTO_SUBMITTED', 'GRADED'].includes(attempt.status)
        ) {
            const error = new Error('Điểm tự luận, câu hỏi hoặc trạng thái bài làm không hợp lệ');
            error.statusCode = 400;
            throw error;
        }

        const answer = (await examRepo.getStudentAnswers(attemptId)).find(a => a.questionId === questionId);
        if (!answer) {
            await examRepo.saveStudentAnswer({ attemptId, questionId });
        }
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
        await this.autoSubmitExpiredAttempts({ examId });
        return await examRepo.getAttemptsByExamId(examId);
    }

    async getAttemptDetail(attemptId, currentUser) {
        await this.autoSubmitExpiredAttempts({ attemptId });

        const attempt = await examRepo.findAttemptById(attemptId);
        if (!attempt) {
            const error = new Error('Lượt làm bài không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        if (currentUser.role === 'STUDENT') {
            await this.assertAttemptOwner(attempt, currentUser);
            const canViewResult = attempt.status !== 'IN_PROGRESS' && this._canViewExamResult(attempt);
            if (!canViewResult) {
                return {
                    attemptId: attempt.attemptId,
                    examId: attempt.examId,
                    examTitle: attempt.examTitle,
                    status: attempt.status,
                    resultMode: attempt.resultMode,
                    canViewResult: false,
                    score: null,
                    totalScore: attempt.totalScore,
                    startedAt: attempt.startedAt,
                    submittedAt: attempt.submittedAt,
                    questions: null
                };
            }

            const questionsWithAnswers = await examRepo.getExamQuestions(attempt.examId, true);
            const studentAnswers = await examRepo.getStudentAnswers(attempt.attemptId);
            const answerMap = new Map();
            studentAnswers.forEach(a => answerMap.set(a.questionId, a));

            const detailedQuestions = questionsWithAnswers.map(q => {
                const studentAns = answerMap.get(q.questionId);
                return {
                    questionId: q.questionId,
                    type: q.type,
                    content: q.content,
                    score: q.score,
                    earnedScore: studentAns ? studentAns.score : (q.type === 'ESSAY' ? null : 0),
                    isCorrect: studentAns ? studentAns.isCorrect : (q.type === 'ESSAY' ? null : false),
                    selectedOptions: studentAns ? studentAns.selectedOptions : [],
                    essayAnswer: studentAns ? studentAns.essayAnswer : null,
                    options: q.options
                };
            });

            return {
                attemptId: attempt.attemptId,
                examId: attempt.examId,
                examTitle: attempt.examTitle,
                status: attempt.status,
                resultMode: attempt.resultMode,
                canViewResult: true,
                score: attempt.score,
                totalScore: attempt.totalScore,
                startedAt: attempt.startedAt,
                submittedAt: attempt.submittedAt,
                questions: detailedQuestions
            };
        }

        await assertClassAccess(attempt, currentUser, true);
        const questionsWithAnswers = await examRepo.getExamQuestions(attempt.examId, true);
        const studentAnswers = await examRepo.getStudentAnswers(attempt.attemptId);
        const answerMap = new Map();
        studentAnswers.forEach(a => answerMap.set(a.questionId, a));

        const detailedQuestions = questionsWithAnswers.map(q => {
            const studentAns = answerMap.get(q.questionId);
            return {
                questionId: q.questionId,
                type: q.type,
                content: q.content,
                score: q.score,
                earnedScore: studentAns ? studentAns.score : (q.type === 'ESSAY' ? null : 0),
                isCorrect: studentAns ? studentAns.isCorrect : (q.type === 'ESSAY' ? null : false),
                selectedOptions: studentAns ? studentAns.selectedOptions : [],
                essayAnswer: studentAns ? studentAns.essayAnswer : null,
                options: q.options
            };
        });

        return {
            attemptId: attempt.attemptId,
            examId: attempt.examId,
            examTitle: attempt.examTitle,
            studentId: attempt.studentId,
            studentName: attempt.studentName,
            studentEmail: attempt.studentEmail,
            studentCode: attempt.studentCode,
            status: attempt.status,
            score: attempt.score,
            totalScore: attempt.totalScore,
            tabSwitchCount: attempt.tabSwitchCount,
            startedAt: attempt.startedAt,
            submittedAt: attempt.submittedAt,
            questions: detailedQuestions
        };
    }

    async getMyExamResult(examId, currentUser, { attemptId } = {}) {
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

        await assertClassAccess(exam, currentUser);
        await this.autoSubmitExpiredAttempts({ examId });

        const allMyAttempts = await examRepo.getStudentAttemptsByExamId(examId, student.studentId);
        const completedAttempts = allMyAttempts.filter(a => ['SUBMITTED', 'AUTO_SUBMITTED', 'GRADED'].includes(a.status));

        const myAttempt = attemptId
            ? completedAttempts.find(a => a.attemptId === attemptId)
            : completedAttempts[0];

        if (!myAttempt) {
            const error = new Error('Bạn chưa có lượt thi nào hoàn thành cho bài thi này');
            error.statusCode = 404;
            throw error;
        }

        const canViewResult = this._canViewExamResult(exam);
        const attemptsHistory = completedAttempts.map(a => ({
            attemptId: a.attemptId,
            status: a.status,
            score: canViewResult ? a.score : null,
            startedAt: a.startedAt,
            submittedAt: a.submittedAt
        }));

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
                attempts: attemptsHistory,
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
                earnedScore: studentAns ? studentAns.score : (q.type === 'ESSAY' ? null : 0),
                isCorrect: studentAns ? studentAns.isCorrect : (q.type === 'ESSAY' ? null : false),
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
            questions: detailedQuestions,
            attempts: attemptsHistory
        };
    }

    async updateExam(examId, data, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam || exam.status === 'ARCHIVED') {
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

        const nextStartTime = data.startTime ? new Date(data.startTime) : new Date(exam.startTime);
        const nextEndTime = data.endTime ? new Date(data.endTime) : new Date(exam.endTime);
        if (Number.isNaN(nextStartTime.getTime()) || Number.isNaN(nextEndTime.getTime()) || nextEndTime <= nextStartTime) {
            const error = new Error('Thời gian kết thúc phải lớn hơn thời gian bắt đầu bài thi');
            error.statusCode = 400;
            throw error;
        }

        const existingAttempts = await examRepo.countAllAttemptsByExamId(examId);
        const structuralChanged =
            data.startTime !== undefined ||
            data.durationMinutes !== undefined ||
            data.totalScore !== undefined ||
            data.shuffleQuestions !== undefined ||
            data.shuffleAnswers !== undefined;

        if (existingAttempts > 0 && structuralChanged) {
            const error = new Error('Bài thi đã có lượt làm bài, không thể thay đổi cấu hình thời lượng, thang điểm hoặc xáo trộn');
            error.statusCode = 409;
            throw error;
        }

        return await examRepo.updateExam(examId, data);
    }

    async deleteExam(examId, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam || exam.status === 'ARCHIVED') {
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

        const deleted = await examRepo.deleteExam(examId);
        return {
            message: 'Đã lưu trữ bài thi thành công',
            data: deleted
        };
    }
}

module.exports = new ExamService();
