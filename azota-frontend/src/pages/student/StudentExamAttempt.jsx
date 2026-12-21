import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  getStudentExamErrorMessage,
  getStudentExamIntro,
  saveStudentExamAnswer,
  startStudentExamAttempt,
  submitStudentExamAttempt,
} from "../../services/studentExamService";
import "../../styles/StudentExams.css";

const formatRemaining = (milliseconds) => {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

const hasAnswer = (question, answer) => question.type === "ESSAY"
  ? Boolean(answer?.essayAnswer?.trim())
  : Boolean(answer?.selectedOptions?.length);

export default function StudentExamAttempt() {
  const { examId } = useParams();
  return <ExamAttemptContent key={examId} examId={examId} />;
}

function ExamAttemptContent({ examId }) {
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const answersRef = useRef({});
  const versionsRef = useRef(new Map());
  const attemptIdRef = useRef(null);
  const [saveState, setSaveState] = useState({});
  const [saveErrors, setSaveErrors] = useState({});
  const queuesRef = useRef(new Map());
  const timersRef = useRef(new Map());
  const dirtyRef = useRef(new Set());
  const deadlineRef = useRef(null);
  const submitStartedRef = useRef(false);
  const autoRetryAtRef = useRef(0);
  const [remainingMs, setRemainingMs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const intro = await getStudentExamIntro(examId);
        if (!active) return;
        const closed = intro.status !== "PUBLISHED" || new Date(intro.serverTime) >= new Date(intro.endTime);
        if (intro.activeAttemptId && closed) {
          try {
            await submitStudentExamAttempt(intro.activeAttemptId, true);
          } catch (error) {
            if (error.response?.status !== 400) throw error;
          }
          if (active) navigate(`/student/results/${encodeURIComponent(examId)}`, { replace: true });
          return;
        }
        let data;
        try {
          data = await startStudentExamAttempt(examId);
        } catch (error) {
          if (!intro.activeAttemptId || error.response?.status !== 403) throw error;
          try {
            await submitStudentExamAttempt(intro.activeAttemptId, true);
          } catch (submitError) {
            if (submitError.response?.status !== 400) throw submitError;
          }
          if (active) navigate(`/student/results/${encodeURIComponent(examId)}`, { replace: true });
          return;
        }
        if (!active) return;
        const restored = Object.fromEntries(data.savedAnswers.map((answer) => [answer.questionId, {
          selectedOptions: Array.isArray(answer.selectedOptions) ? answer.selectedOptions : [],
          essayAnswer: answer.essayAnswer || "",
        }]));
        answersRef.current = restored;
        attemptIdRef.current = data.attemptId;
        setAnswers(restored);
        setAttempt(data);
        const remaining = Math.max(0, new Date(data.expiresAt).getTime() - new Date(data.serverTime).getTime());
        deadlineRef.current = performance.now() + remaining;
        setRemainingMs(remaining);
      } catch (error) {
        if (active) setLoadError(getStudentExamErrorMessage(error));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [examId, navigate]);

  const queueSave = useCallback((questionId, value) => {
    if (!attempt) return Promise.resolve();
    const version = versionsRef.current.get(questionId) || 0;
    dirtyRef.current.add(questionId);
    setSaveState((current) => ({ ...current, [questionId]: "saving" }));
    const previous = queuesRef.current.get(questionId) || Promise.resolve();
    const request = previous.catch(() => {}).then(() => saveStudentExamAnswer(attempt.attemptId, {
      questionId,
      selectedOptions: value.selectedOptions || [],
      essayAnswer: value.essayAnswer || "",
    }));
    queuesRef.current.set(questionId, request);
    request.then(() => {
      if (queuesRef.current.get(questionId) !== request || versionsRef.current.get(questionId) !== version) return;
      dirtyRef.current.delete(questionId);
      setSaveState((current) => ({ ...current, [questionId]: "saved" }));
      setSaveErrors((current) => ({ ...current, [questionId]: "" }));
    }).catch((error) => {
      if (queuesRef.current.get(questionId) !== request || versionsRef.current.get(questionId) !== version) return;
      setSaveState((current) => ({ ...current, [questionId]: "error" }));
      setSaveErrors((current) => ({ ...current, [questionId]: getStudentExamErrorMessage(error) }));
    });
    return request;
  }, [attempt]);

  const changeAnswer = (questionId, value, essay = false) => {
    versionsRef.current.set(questionId, (versionsRef.current.get(questionId) || 0) + 1);
    answersRef.current = { ...answersRef.current, [questionId]: value };
    setAnswers(answersRef.current);
    dirtyRef.current.add(questionId);
    setSaveState((current) => ({ ...current, [questionId]: "saving" }));
    const oldTimer = timersRef.current.get(questionId);
    if (oldTimer) window.clearTimeout(oldTimer);
    timersRef.current.delete(questionId);
    if (essay) {
      const timer = window.setTimeout(() => {
        timersRef.current.delete(questionId);
        queueSave(questionId, answersRef.current[questionId]);
      }, 700);
      timersRef.current.set(questionId, timer);
    } else {
      queueSave(questionId, value);
    }
  };

  const flushAnswers = useCallback(async () => {
    for (const [questionId, timer] of timersRef.current) {
      window.clearTimeout(timer);
      queueSave(questionId, answersRef.current[questionId]);
    }
    timersRef.current.clear();
    const outcomes = await Promise.allSettled([...queuesRef.current.values()]);
    if (outcomes.some((outcome) => outcome.status === "rejected")) {
      throw new Error("Có đáp án chưa lưu được. Hãy thử lưu lại trước khi nộp.");
    }
  }, [queueSave]);

  const finishAttempt = useCallback(async (automatic) => {
    if (!attempt || submitStartedRef.current) return;
    submitStartedRef.current = true;
    setSubmitting(true);
    setSubmitError("");
    try {
      if (automatic) {
        try { await flushAnswers(); } catch { /* BE quyết định hạn lưu; vẫn phải nộp khi hết giờ. */ }
      } else {
        await flushAnswers();
      }
      await submitStudentExamAttempt(attempt.attemptId, automatic);
      navigate(`/student/results/${encodeURIComponent(examId)}`, { replace: true });
    } catch (error) {
      const message = getStudentExamErrorMessage(error);
      if (error.response?.status === 400 && message.includes("đã được nộp")) {
        navigate(`/student/results/${encodeURIComponent(examId)}`, { replace: true });
        return;
      }
      setSubmitError(message);
      submitStartedRef.current = false;
      setSubmitting(false);
    }
  }, [attempt, examId, flushAnswers, navigate]);

  useEffect(() => {
    if (!attempt) return undefined;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, deadlineRef.current - performance.now());
      setRemainingMs(remaining);
      if (remaining === 0 && !submitStartedRef.current && performance.now() >= autoRetryAtRef.current) {
        autoRetryAtRef.current = performance.now() + 5000;
        finishAttempt(true);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, finishAttempt]);

  useEffect(() => {
    const warn = (event) => {
      if (dirtyRef.current.size === 0 || submitStartedRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    const queues = queuesRef.current;
    return () => {
      for (const [questionId, timer] of timers) {
        window.clearTimeout(timer);
        const attemptId = attemptIdRef.current;
        const value = answersRef.current[questionId];
        if (attemptId && value) {
          const previous = queues.get(questionId) || Promise.resolve();
          previous.catch(() => {}).then(() => saveStudentExamAnswer(attemptId, {
            questionId,
            selectedOptions: value.selectedOptions || [],
            essayAnswer: value.essayAnswer || "",
          })).catch(() => {});
        }
      }
      timers.clear();
    };
  }, []);

  const submitVoluntarily = () => {
    if (!attempt) return;
    const unanswered = attempt.questions.filter((question) => !hasAnswer(question, answersRef.current[question.questionId])).length;
    if (unanswered > 0 && !window.confirm(`Còn ${unanswered} câu chưa trả lời. Bạn vẫn muốn nộp bài?`)) return;
    finishAttempt(false);
  };

  return (
    <div className="student-exams-page">
      <Link className="student-exam-back" to={`/student/exams/${encodeURIComponent(examId)}`}>← Thông tin bài thi</Link>
      {loading && <p role="status">Đang khôi phục lượt làm bài...</p>}
      {loadError && <p className="student-exam-error" role="alert">{loadError}</p>}
      {attempt && (
        <>
          <div className="student-exam-attempt-header">
            <h1>{attempt.examTitle}</h1>
            <div className="student-exam-timer" role="timer" aria-live="off">Còn lại: {formatRemaining(remainingMs || 0)}</div>
          </div>
          <p className="student-exam-muted">Đáp án được lưu lên máy chủ. Nếu lưu lỗi, hãy thử lại trước khi nộp.</p>
          {attempt.questions.map((question, index) => {
            const answer = answers[question.questionId] || { selectedOptions: [], essayAnswer: "" };
            return (
              <section className="student-exam-card" key={question.questionId}>
                <h2>Câu {index + 1}: {question.content}</h2>
                <p className="student-exam-muted">{question.score} điểm</p>
                {question.type === "ESSAY" ? (
                  <textarea
                    className="student-exam-essay"
                    rows={6}
                    value={answer.essayAnswer}
                    disabled={submitting || remainingMs === 0}
                    onChange={(event) => changeAnswer(question.questionId, { essayAnswer: event.target.value, selectedOptions: [] }, true)}
                    onBlur={() => {
                      const timer = timersRef.current.get(question.questionId);
                      if (timer) {
                        window.clearTimeout(timer);
                        timersRef.current.delete(question.questionId);
                        queueSave(question.questionId, answersRef.current[question.questionId]);
                      }
                    }}
                    aria-label={`Câu trả lời tự luận ${index + 1}`}
                  />
                ) : (
                  <div className="student-exam-options">
                    {question.options?.map((option) => {
                      const checked = answer.selectedOptions.includes(option.optionId);
                      return (
                        <label key={option.optionId}>
                          <input
                            type={question.type === "MULTIPLE_ANSWER" ? "checkbox" : "radio"}
                            name={`question-${question.questionId}`}
                            checked={checked}
                            disabled={submitting || remainingMs === 0}
                            onChange={() => {
                              const selectedOptions = question.type === "MULTIPLE_ANSWER"
                                ? checked ? answer.selectedOptions.filter((id) => id !== option.optionId) : [...answer.selectedOptions, option.optionId]
                                : [option.optionId];
                              changeAnswer(question.questionId, { selectedOptions, essayAnswer: "" });
                            }}
                          />
                          <span>{option.content}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
                <p className={`student-exam-save ${saveState[question.questionId] || ""}`} role="status">
                  {saveState[question.questionId] === "saving" ? "Đang lưu..." : saveState[question.questionId] === "saved" ? "Đã lưu" : saveState[question.questionId] === "error" ? `Lưu lỗi: ${saveErrors[question.questionId]}` : ""}
                  {saveState[question.questionId] === "error" && <button type="button" onClick={() => queueSave(question.questionId, answersRef.current[question.questionId])}>Thử lại</button>}
                </p>
              </section>
            );
          })}
          {submitError && <p className="student-exam-error" role="alert">{submitError}</p>}
          {remainingMs === 0 && <p className="student-exam-notice" role="status">{submitting ? "Hết giờ. Đang tự nộp bài..." : "Hết giờ. Nếu tự nộp lỗi, hệ thống sẽ thử lại."}</p>}
          <button className="student-exam-submit" type="button" disabled={submitting || remainingMs === 0} onClick={submitVoluntarily}>{submitting ? "Đang nộp..." : "Nộp bài"}</button>
        </>
      )}
    </div>
  );
}
