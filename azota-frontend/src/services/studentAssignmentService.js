import axiosClient from "../api/axiosClient";
import { listStudentClasses } from "./studentClassService";

export const getStudentAssignmentErrorMessage = (error) => {
  const body = error.response?.data;
  if (body?.errors?.[0]?.message) return body.errors[0].message;
  if (body?.message) return body.message;
  if (error.isAxiosError && !error.response) return "Không thể kết nối máy chủ. Vui lòng thử lại.";
  return error.message || "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
};

const readData = (response) => {
  if (response.data?.success !== true) {
    throw new Error(response.data?.message || "Dữ liệu máy chủ không hợp lệ.");
  }
  return response.data.data;
};

export async function listStudentAssignments() {
  const classes = await listStudentClasses();
  const groups = await Promise.all(classes.map(async (classRoom) => {
    const rows = readData(await axiosClient.get(`/classes/${encodeURIComponent(classRoom.classId)}/assignments`));
    if (!Array.isArray(rows)) throw new Error("Danh sách bài tập không hợp lệ.");
    return rows.map((assignment) => ({
      ...assignment,
      className: classRoom.className,
      classCode: classRoom.classCode,
    }));
  }));
  return { classes, assignments: groups.flat() };
}

export async function getStudentAssignment(assignmentId) {
  const assignment = readData(await axiosClient.get(`/assignments/${encodeURIComponent(assignmentId)}`));
  if (!assignment?.assignmentId) throw new Error("Bài tập không hợp lệ.");
  return assignment;
}

export async function getMyAssignmentSubmission(assignmentId) {
  const submission = readData(await axiosClient.get(`/assignments/${encodeURIComponent(assignmentId)}/my-submission`));
  if (submission !== null && !submission?.submissionId) throw new Error("Bài nộp không hợp lệ.");
  return submission;
}

export async function submitStudentAssignment(assignmentId, { content, file }) {
  const formData = new FormData();
  if (content) formData.append("content", content);
  if (file) formData.append("file", file);
  const response = await axiosClient.post(`/assignments/${encodeURIComponent(assignmentId)}/submit`, formData, { timeout: 30000 });
  return { submission: readData(response), message: response.data.message };
}
