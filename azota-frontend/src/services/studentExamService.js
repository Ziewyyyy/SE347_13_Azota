import axiosClient from "../api/axiosClient";
import { listStudentClasses } from "./studentClassService";

export const getStudentExamErrorMessage = (error) => {
  const body = error.response?.data;
  if (body?.errors?.[0]?.message) return body.errors[0].message;
  if (body?.message) return body.message;
  if (error.isAxiosError && !error.response) return "Không thể kết nối máy chủ. Vui lòng thử lại.";
  return error.message || "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
};

const readData = (response) => {
  if (response.data?.success !== true) throw new Error(response.data?.message || "Dữ liệu máy chủ không hợp lệ.");
  return response.data.data;
};

export async function listStudentExams() {
  const classes = await listStudentClasses();
  const groups = await Promise.all(classes.map(async (classRoom) => {
    const exams = readData(await axiosClient.get(`/classes/${encodeURIComponent(classRoom.classId)}/exams`));
    if (!Array.isArray(exams)) throw new Error("Danh sách bài thi không hợp lệ.");
    return exams.map((exam) => ({ ...exam, className: classRoom.className }));
  }));
  return { classes, exams: groups.flat() };
}

export async function getStudentExamIntro(examId) {
  const intro = readData(await axiosClient.get(`/exams/${encodeURIComponent(examId)}/intro`));
  if (!intro?.examId || !intro?.serverTime) throw new Error("Thông tin bài thi không hợp lệ.");
  return intro;
}

export async function startStudentExamAttempt(examId) {
  const attempt = readData(await axiosClient.post(`/exams/${encodeURIComponent(examId)}/attempts`));
  if (!attempt?.attemptId || !attempt?.expiresAt || !attempt?.serverTime || !Array.isArray(attempt.questions) || !Array.isArray(attempt.savedAnswers)) {
    throw new Error("Dữ liệu lượt làm bài không hợp lệ.");
  }
  return attempt;
}

export async function saveStudentExamAnswer(attemptId, answer) {
  return readData(await axiosClient.patch(`/exams/attempts/${encodeURIComponent(attemptId)}/answers`, answer));
}

export async function submitStudentExamAttempt(attemptId, isAutoSubmit) {
  const { data } = await axiosClient.post(`/exams/attempts/${encodeURIComponent(attemptId)}/submit`, { isAutoSubmit });
  if (data?.success !== true || !data.attemptId) throw new Error(data?.message || "Không thể nộp bài thi.");
  return data;
}

export async function getStudentExamResult(examId) {
  const result = readData(await axiosClient.get(`/exams/${encodeURIComponent(examId)}/my-result`));
  if (!result?.attemptId || typeof result.canViewResult !== "boolean") throw new Error("Kết quả bài thi không hợp lệ.");
  return result;
}
