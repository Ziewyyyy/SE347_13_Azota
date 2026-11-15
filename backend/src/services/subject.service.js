const subjectRepo = require('../repositories/subject.respository');

class SubjectService {
    async getAllSubjects(query, currentUser) {
        // Nếu không phải ADMIN và không truyền status thì mặc định chỉ xem môn ACTIVE
        if (currentUser && currentUser.role !== 'ADMIN' && !query.status) {
            query.status = 'ACTIVE';
        }
        return await subjectRepo.findAll(query);
    }

    async getSubjectById(subjectId) {
        let subject = await subjectRepo.findById(subjectId);
        if (!subject) {
            subject = await subjectRepo.findByCode(subjectId);
        }
        if (!subject) {
            const error = new Error('Môn học không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        return subject;
    }

    async createSubject({ subjectCode, subjectName, credits, description }) {
        const existing = await subjectRepo.findByCode(subjectCode);
        if (existing) {
            const error = new Error(`Mã môn học '${subjectCode}' đã tồn tại`);
            error.statusCode = 409;
            throw error;
        }

        return await subjectRepo.create({
            subjectCode,
            subjectName,
            credits,
            description
        });
    }

    async updateSubject(subjectId, updateData) {
        const subject = await this.getSubjectById(subjectId);
        return await subjectRepo.update(subject.subjectId, updateData);
    }

    async deleteOrDeactivateSubject(subjectId) {
        const subject = await this.getSubjectById(subjectId);
        const realId = subject.subjectId;

        const classCount = await subjectRepo.countClassesBySubject(realId);
        const questionCount = await subjectRepo.countQuestionsBySubject(realId);

        // SRS FR-SUBJECT-03: Nếu đã có lớp hoặc câu hỏi -> Chuyển sang INACTIVE để bảo toàn lịch sử
        if (classCount > 0 || questionCount > 0) {
            await subjectRepo.update(realId, { status: 'INACTIVE' });
            return {
                message: 'Môn học đã phát sinh lớp học hoặc câu hỏi nên được chuyển sang trạng thái VÔ HIỆU HÓA (INACTIVE) để bảo toàn dữ liệu lịch sử.',
                deactivated: true
            };
        }

        await subjectRepo.delete(realId);
        return {
            message: 'Đã xóa môn học thành công',
            deleted: true
        };
    }
}

module.exports = new SubjectService();
