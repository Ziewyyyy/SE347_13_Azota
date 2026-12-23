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

  // Read published results through the result endpoint; never use the list's raw score.
  const attempted = classData.flatMap(({ classRoom, exams }) => exams.filter(e => e.myAttemptsCount > 0).map(e => ({ ...e, className: classRoom.className })));
  const outcomes = await Promise.allSettled(attempted.map(async exam => {
    try {
      const { data } = await axiosClient.get(`/exams/${encodeURIComponent(exam.examId)}/my-result`);
      if (!data?.success || !data.data) throw new Error('Dữ liệu kết quả không hợp lệ.');
      const result = data.data;
      return result.canViewResult && result.score != null && Array.isArray(result.questions) && result.questions.every(q => q.type !== 'ESSAY' || q.earnedScore != null)
        ? { examId: exam.examId, title: exam.title, className: exam.className, score: result.score, totalScore: result.totalScore, submittedAt: result.submittedAt }
        : null;
    } catch (error) {
      if (error.response?.status === 404) return null; // No completed attempt yet.
      throw error;
    }
  }));
  const recentResults = outcomes.flatMap(outcome => outcome.status === 'fulfilled' && outcome.value ? [outcome.value] : [])
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)).slice(0, 5);
  return {
    recentResults,
    resultsError: outcomes.some(outcome => outcome.status === 'rejected'),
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
