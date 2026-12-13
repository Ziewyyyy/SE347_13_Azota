import axiosClient from "../api/axiosClient";

const readRows = (response) => {
  const body = response.data;
  if (body?.success !== true || !Array.isArray(body.data)) {
    throw new Error("Dữ liệu máy chủ không hợp lệ.");
  }
  return body.data;
};

export async function getStudentDashboard() {
  const classes = readRows(await axiosClient.get("/classes"));
  const classData = await Promise.all(classes.map(async (classRoom) => {
    const classId = encodeURIComponent(classRoom.classId);
    const [assignments, exams] = await Promise.all([
      axiosClient.get(`/classes/${classId}/assignments`).then(readRows),
      axiosClient.get(`/classes/${classId}/exams`).then(readRows),
    ]);
    return { classRoom, assignments, exams };
  }));

  const now = Date.now();
  const upcomingAssignments = classData
    .flatMap(({ classRoom, assignments }) => assignments.map((item) => ({
      ...item,
      className: classRoom.className,
    })))
    .filter((item) => !item.submissionId && new Date(item.startTime).getTime() <= now && new Date(item.deadline).getTime() >= now)
    .sort((a, b) => new Date(a.deadline) - new Date(b.deadline));

  const upcomingExams = classData
    .flatMap(({ classRoom, exams }) => exams.map((item) => ({
      ...item,
      className: classRoom.className,
    })))
    .filter((item) => item.status === "PUBLISHED" && new Date(item.startTime).getTime() > now)
    .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

  return {
    classes,
    upcomingAssignments,
    upcomingExams,
    stats: {
      totalClasses: classes.length,
      pendingAssignments: upcomingAssignments.length,
      upcomingExams: upcomingExams.length,
    },
  };
}
