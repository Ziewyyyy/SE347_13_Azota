const subjectRepo = require('../repositories/subject.repository');
const { httpError } = require('../../utils/http-error');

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
        try {
            return await subjectRepo.create({ subjectCode, subjectName, credits, description });
        } catch (error) {
            if (error.constraint === 'subjects_subjectCode_key') {
                throw httpError(409, `Mã môn học '${subjectCode}' đã tồn tại`);
            }
            throw error;
        }
    }

    async updateSubject(subjectId, updateData) {
        const subject = await this.getSubjectById(subjectId);
        return await subjectRepo.update(subject.subjectId, updateData);
    }

    async deleteOrDeactivateSubject(subjectId) {
        const subject = await this.getSubjectById(subjectId);
        await subjectRepo.update(subject.subjectId, { status: 'INACTIVE' });
        return {
            message: 'Đã vô hiệu hóa môn học',
            status: 'INACTIVE',
            deactivated: true
        };
    }
}

module.exports = new SubjectService();
