import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  getMyAssignmentSubmission,
  getStudentAssignment,
  getStudentAssignmentErrorMessage,
  submitStudentAssignment,
} from "../../services/studentAssignmentService";
import "../../styles/StudentAssignments.css";

const formatDate = (value) => value ? new Date(value).toLocaleString("vi-VN") : "Chưa cập nhật";
const statusNames = { SUBMITTED: "Đã nộp", LATE: "Nộp muộn", GRADED: "Đã chấm" };
const isHttpUrl = (value) => /^https?:\/\//i.test(value || "");

export default function StudentAssignmentDetail() {
  const { assignmentId } = useParams();
  return <AssignmentDetailContent key={assignmentId} assignmentId={assignmentId} />;
}

function AssignmentDetailContent({ assignmentId }) {
  const [assignment, setAssignment] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [content, setContent] = useState("");
  const [file, setFile] = useState(null);
  const fileInputRef = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitMessage, setSubmitMessage] = useState("");
  const [serverRestriction, setServerRestriction] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      getStudentAssignment(assignmentId),
      getMyAssignmentSubmission(assignmentId),
    ])
      .then(([detail, existing]) => {
        if (!active) return;
        setAssignment(detail);
        setSubmission(existing);
        setContent(existing?.content || "");
      })
      .catch((error) => { if (active) setLoadError(getStudentAssignmentErrorMessage(error)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [assignmentId]);

  const deadlinePassed = assignment?.deadline && new Date(assignment.deadline).getTime() < now;
  const notStarted = assignment?.startTime && new Date(assignment.startTime).getTime() > now;
  let unavailableReason = serverRestriction;
  if (!unavailableReason && notStarted) unavailableReason = "Chưa đến thời gian nộp bài tập.";
  if (!unavailableReason && submission && !assignment.allowResubmission) unavailableReason = "Bài tập không cho phép nộp lại.";
  if (!unavailableReason && submission && deadlinePassed) unavailableReason = "Đã quá hạn nộp lại.";
  if (!unavailableReason && !submission && deadlinePassed && !assignment.allowLate) unavailableReason = "Đã quá hạn nộp và bài tập không cho phép nộp muộn.";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitError("");
    setSubmitMessage("");
    const trimmedContent = content.trim();
    if (!trimmedContent && !file) {
      setSubmitError("Vui lòng nhập nội dung hoặc chọn file nộp bài.");
      return;
    }
    if (file && file.size > 25 * 1024 * 1024) {
      setSubmitError("File nộp bài không được vượt quá 25 MB.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitStudentAssignment(assignmentId, { content: trimmedContent, file });
      setSubmission(result.submission);
      setContent(result.submission.content || "");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setSubmitMessage(result.message || "Đã nộp bài tập.");
      try {
        setSubmission(await getMyAssignmentSubmission(assignmentId));
      } catch {
        setSubmitError("Đã nộp bài nhưng chưa thể tải lại trạng thái. Hãy làm mới trang để kiểm tra.");
      }
    } catch (error) {
      const message = getStudentAssignmentErrorMessage(error);
      if (error.response?.status === 403) setServerRestriction(message);
      else setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="student-assignments-page">
      <Link className="student-assignment-back" to="/student/assignments">← Bài tập của tôi</Link>
      {loading && <p role="status">Đang tải bài tập...</p>}
      {loadError && <p className="student-assignment-error" role="alert">{loadError}</p>}
      {!loading && assignment && (
        <>
          <section className="student-assignment-detail-card">
            <p className="student-assignment-class-name"><Link to={`/student/classes/${encodeURIComponent(assignment.classId)}`}>{assignment.className}</Link></p>
            <h1>{assignment.title}</h1>
            <p className="student-assignment-description">{assignment.description || "Không có mô tả."}</p>
            <dl>
              <div><dt>Mở từ</dt><dd>{formatDate(assignment.startTime)}</dd></div>
              <div><dt>Hạn nộp</dt><dd>{formatDate(assignment.deadline)}</dd></div>
              <div><dt>Điểm tối đa</dt><dd>{assignment.maxScore}</dd></div>
              <div><dt>Nộp muộn</dt><dd>{assignment.allowLate ? "Được phép" : "Không cho phép"}</dd></div>
              <div><dt>Nộp lại</dt><dd>{assignment.allowResubmission ? "Được phép trước hạn" : "Không cho phép"}</dd></div>
            </dl>
            {isHttpUrl(assignment.fileUrl) && <a href={assignment.fileUrl} target="_blank" rel="noreferrer">Xem file bài tập</a>}
          </section>

          <section className="student-assignment-detail-card">
            <h2>Bài nộp của tôi</h2>
            {!submission ? <p>Chưa nộp bài.</p> : (
              <div className="student-assignment-submission">
                <p><strong>Trạng thái:</strong> {statusNames[submission.status] || submission.status}</p>
                <p><strong>Thời gian nộp:</strong> {formatDate(submission.submittedAt)}</p>
                {submission.content && <p className="student-assignment-description"><strong>Nội dung:</strong> {submission.content}</p>}
                {isHttpUrl(submission.fileUrl) && <p><a href={submission.fileUrl} target="_blank" rel="noreferrer">Xem file đã nộp</a></p>}
                {submission.status === "GRADED" && (
                  <>
                    <p><strong>Điểm:</strong> {submission.score ?? "Chưa có"}/{assignment.maxScore}</p>
                    <p><strong>Nhận xét:</strong> {submission.feedback || "Chưa có nhận xét."}</p>
                  </>
                )}
              </div>
            )}
          </section>

          <section className="student-assignment-detail-card">
            <h2>{submission ? "Nộp lại bài tập" : "Nộp bài tập"}</h2>
            {unavailableReason ? <p className="student-assignment-error" role="status">{unavailableReason}</p> : (
              <form className="student-assignment-submit-form" onSubmit={handleSubmit}>
                <label htmlFor="assignment-content">Nội dung bài nộp</label>
                <textarea id="assignment-content" value={content} onChange={(event) => setContent(event.target.value)} rows={6} disabled={submitting} placeholder="Nhập nội dung hoặc đường dẫn bài làm" />
                <label htmlFor="assignment-file">File bài nộp</label>
                <input id="assignment-file" ref={fileInputRef} type="file" onChange={(event) => setFile(event.target.files?.[0] || null)} disabled={submitting} />
                <p>Có thể nộp nội dung, file hoặc cả hai. File tối đa 25 MB.</p>
                <button type="submit" disabled={submitting}>{submitting ? "Đang nộp..." : submission ? "Nộp lại" : "Nộp bài"}</button>
              </form>
            )}
            {submitError && <p className="student-assignment-error" role="alert">{submitError}</p>}
            {submitMessage && <p className="student-assignment-success" role="status">{submitMessage}</p>}
          </section>
        </>
      )}
    </div>
  );
}
