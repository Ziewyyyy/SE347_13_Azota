import { useEffect, useState } from "react";
import { listClasses, saveClass, classStudents } from "../../services/adminApi";
import { getSubjects } from "../../services/subjectManagementService";
import "../../styles/ClassManagement.css";
const blank = () => ({
  classCode: "",
  className: "",
  subjectId: "",
  teacherId: "",
  semester: "HK1",
  academicYear: new Date().getFullYear(),
  status: "ACTIVE",
});
export default function ClassManagement() {
  const [rows, setRows] = useState(null),
    [subjects, setSubjects] = useState([]),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [revision, refresh] = useState(0),
    [error, setError] = useState(""),
    [form, setForm] = useState(null),
    [selected, setSelected] = useState(null),
    [members, setMembers] = useState(null),
    [busy, setBusy] = useState(false),
    [formError, setFormError] = useState("");
  useEffect(() => {
    let active = true;
    listClasses({
      search: search.trim() || undefined,
      status: status || undefined,
    })
      .then((r) => {
        if (!Array.isArray(r.data))
          throw new Error("Danh sách lớp không hợp lệ");
        if (active) setRows(r.data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [search, status, revision]);
  useEffect(() => {
    let active = true;
    getSubjects()
      .then((r) => {
        if (active) setSubjects(r);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  function open(row) {
    setSelected(row);
    setForm(row ? { ...row } : blank());
    setFormError("");
    setMembers(null);
  }
  async function detail(row) {
    setSelected(row);
    setForm(null);
    setMembers(null);
    setFormError("");
    setBusy(true);
    try {
      const r = await classStudents(row.classId);
      if (!Array.isArray(r.data?.students))
        throw new Error("Danh sách sinh viên không hợp lệ");
      setMembers(r.data.students);
    } catch (e) {
      setFormError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    setFormError("");
    const {
      classCode,
      className,
      subjectId,
      teacherId,
      semester,
      academicYear,
      status,
    } = form;
    const common = {
      className: className.trim(),
      teacherId: teacherId.trim(),
      semester: semester.trim(),
      academicYear: Number(academicYear),
    };
    if (
      common.className.length < 2 ||
      !common.teacherId ||
      !common.semester ||
      !Number.isInteger(common.academicYear) ||
      (!selected && (!subjectId || classCode.trim().length < 2))
    ) {
      setFormError(
        "Kiểm tra mã lớp, tên lớp, môn, giảng viên, học kỳ và năm học.",
      );
      return;
    }
    setBusy(true);
    try {
      await saveClass(
        selected?.classId,
        selected
          ? { ...common, status }
          : { ...common, classCode: classCode.trim(), subjectId },
      );
      setForm(null);
      setSelected(null);
      setRows(null);
      setError("");
      refresh((n) => n + 1);
    } catch (e) {
      setFormError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const change = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  return (
    <div className="cm-page">
      <div className="cm-heading">
        <h1>Quản lý lớp học</h1>
        <button className="cm-add" disabled={busy} onClick={() => open(null)}>
          Tạo lớp
        </button>
      </div>
      <div className="cm-panel">
        <div className="cm-search">
          <input
            aria-label="Tìm lớp"
            placeholder="Mã hoặc tên lớp"
            value={search}
            onChange={(e) => {
              setRows(null);
              setError("");
              setSearch(e.target.value);
            }}
          />
        </div>
        <div className="cm-filters">
          <label>
            Trạng thái{" "}
            <select
              value={status}
              onChange={(e) => {
                setRows(null);
                setError("");
                setStatus(e.target.value);
              }}
            >
              <option value="">Tất cả</option>
              {["ACTIVE", "CLOSED", "ARCHIVED"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
        {error && (
          <p role="alert">
            {error}{" "}
            <button
              onClick={() => {
                setError("");
                refresh((n) => n + 1);
              }}
            >
              Thử lại
            </button>
          </p>
        )}
        {!rows && !error && (
          <p className="admin-state" role="status">
            Đang tải...
          </p>
        )}
        {rows && (
          <div className="cm-scroll">
            <table className="cm-table">
              <thead>
                <tr>
                  {[
                    "Mã lớp",
                    "Tên lớp",
                    "Môn",
                    "Giảng viên",
                    "Sĩ số",
                    "Trạng thái",
                    "Thao tác",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.classId}>
                    <td>{r.classCode}</td>
                    <td>{r.className}</td>
                    <td>{r.subjectName}</td>
                    <td>{r.teacherName}</td>
                    <td>{r.studentCount}</td>
                    <td>
                      <span
                        className={`admin-status ${r.status === "ACTIVE" ? "active" : "inactive"}`}
                      >
                        {{
                          ACTIVE: "Hoạt động",
                          CLOSED: "Đã đóng",
                          ARCHIVED: "Lưu trữ",
                        }[r.status] || r.status}
                      </span>
                    </td>
                    <td>
                      <button disabled={busy} onClick={() => detail(r)}>
                        Chi tiết
                      </button>{" "}
                      <button disabled={busy} onClick={() => open(r)}>
                        Sửa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p className="admin-state">Không có lớp học.</p>}
          </div>
        )}
      </div>
      {(form || selected) && (
        <div className="cm-backdrop">
          <div className="cm-modal" role="dialog" aria-modal="true">
            <div className="cm-modal-head">
              <h2>
                {form ? (selected ? "Sửa lớp" : "Tạo lớp") : selected.className}
              </h2>
              <button
                disabled={busy}
                onClick={() => {
                  setForm(null);
                  setSelected(null);
                }}
              >
                Đóng
              </button>
            </div>
            {form ? (
              <form onSubmit={submit}>
                <fieldset disabled={busy}>
                  <label>
                    Mã lớp
                    <input
                      required
                      disabled={!!selected}
                      value={form.classCode}
                      onChange={(e) => change("classCode", e.target.value)}
                    />
                  </label>
                  <label>
                    Tên lớp
                    <input
                      required
                      value={form.className}
                      onChange={(e) => change("className", e.target.value)}
                    />
                  </label>
                  <label>
                    Môn học
                    <select
                      required
                      disabled={!!selected}
                      value={form.subjectId}
                      onChange={(e) => change("subjectId", e.target.value)}
                    >
                      <option value="">Chọn môn</option>
                      {subjects.map((s) => (
                        <option key={s.subjectId} value={s.subjectId}>
                          {s.subjectName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Teacher ID
                    <input
                      required
                      value={form.teacherId}
                      onChange={(e) => change("teacherId", e.target.value)}
                    />
                  </label>
                  <p>
                    Nhập teacherId thật do Backend cung cấp (không phải userId
                    hay teacherCode). API danh sách tài khoản chưa trả
                    teacherId.
                  </p>
                  <label>
                    Học kỳ
                    <input
                      required
                      value={form.semester}
                      onChange={(e) => change("semester", e.target.value)}
                    />
                  </label>
                  <label>
                    Năm học
                    <input
                      required
                      type="number"
                      value={form.academicYear}
                      onChange={(e) => change("academicYear", e.target.value)}
                    />
                  </label>
                  {selected && (
                    <label>
                      Trạng thái
                      <select
                        value={form.status}
                        onChange={(e) => change("status", e.target.value)}
                      >
                        {["ACTIVE", "CLOSED", "ARCHIVED"].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button className="cm-primary" type="submit">
                    Lưu
                  </button>
                </fieldset>
              </form>
            ) : (
              <>
                <p>
                  Mã lớp: {selected.classCode} · Mã tham gia:{" "}
                  {selected.inviteCode}
                </p>
                <p>
                  {selected.teacherName} · {selected.semester} /{" "}
                  {selected.academicYear}
                </p>
                {busy && (
                  <p className="admin-state" role="status">
                    Đang tải...
                  </p>
                )}
                {members && (
                  <>
                    <h3>Sinh viên ({members.length})</h3>
                    {members.map((s) => (
                      <p key={s.studentId}>
                        {s.studentCode} — {s.fullName} — {s.email}
                      </p>
                    ))}
                  </>
                )}
              </>
            )}
            {formError && (
              <p role="alert" className="cm-error">
                {formError}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
