
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import { useAuth } from "./context/useAuth";
import ProtectedRoute from "./components/ProtectedRoute";

// Login
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ProfilePage from "./pages/ProfilePage";

// Admin
import AdminLayout from "./layouts/AdminLayout";
import AdminDashboard from "./pages/admin/AdminDashboard";
import UserManagement from "./pages/admin/UserManagement";
import StudentManagement from "./pages/admin/StudentManagement";
import TeacherManagement from "./pages/admin/TeacherManagement";
import SubjectManagement from "./pages/admin/SubjectManagement";
import ClassManagement from "./pages/admin/ClassManagement";
import ActivityLogs from "./pages/admin/ActivityLogs";

// Student
import StudentLayout from "./layouts/StudentLayout";
import StudentDashboard from "./pages/student/StudentDashboard";
import StudentClasses from "./pages/student/StudentClasses";
import StudentClassDetail from "./pages/student/StudentClassDetail";
import StudentAssignments from "./pages/student/StudentAssignments";
import StudentAssignmentDetail from "./pages/student/StudentAssignmentDetail";
import StudentExams from "./pages/student/StudentExams";
import StudentExamIntro from "./pages/student/StudentExamIntro";
import StudentExamAttempt from "./pages/student/StudentExamAttempt";
import StudentResults from "./pages/student/StudentResults";
import StudentExamResult from "./pages/student/StudentExamResult";

// Teacher
import TeacherLayout from "./layouts/TeacherLayout";
import TeacherDashboard from "./pages/teacher/TeacherDashboard";
import { TeacherClasses, TeacherAssignments } from "./pages/teacher/TeacherWork";
import { TeacherQuestions, TeacherExams } from "./pages/teacher/TeacherQuestionExam";
import TeacherExamGrading from "./pages/teacher/TeacherExamGrading";
import TeacherStatistics from "./pages/teacher/TeacherStatistics";
import TeacherNotifications from "./pages/teacher/TeacherNotifications";
  

// ==========================================
// LOGIN ROUTE
// ==========================================
function LoginRoute() {
  const { user, loading } = useAuth();

  if (loading) return <div className="auth-loading" role="status">Đang tải phiên đăng nhập...</div>;

  // Đã đăng nhập thì chuyển về dashboard
  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return <LoginPage />;
}

function RegisterRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div className="auth-loading" role="status">Đang tải phiên đăng nhập...</div>;
  return user ? <Navigate to="/dashboard" replace /> : <RegisterPage />;
}

function ForgotPasswordRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div className="auth-loading" role="status">Đang tải phiên đăng nhập...</div>;
  return user ? <Navigate to="/dashboard" replace /> : <ForgotPasswordPage />;
}

// ==========================================
// DASHBOARD REDIRECT THEO ROLE
// ==========================================
function DashboardRedirect() {
  const { user } = useAuth();

  if (user?.role === "ADMIN") {
    return <Navigate to="/admin" replace />;
  }

  if (user?.role === "STUDENT") {
    return <Navigate to="/student" replace />;
  }

  if (user?.role === "TEACHER") {
    return <Navigate to="/teacher" replace />;
  }

  return <Navigate to="/login" replace />;
}

// ==========================================
// STUDENT PLACEHOLDER
// ==========================================
function StudentPlaceholder() {
  const location = useLocation();

  const titles = {
    "/student/classes": "Lớp học của tôi",
    "/student/assignments": "Bài tập",
    "/student/exams": "Bài kiểm tra",
    "/student/results": "Kết quả học tập",
    "/student/notifications": "Thông báo",
    "/student/profile": "Hồ sơ cá nhân",
  };

  return (
    <div>
      <h1>{titles[location.pathname] || "Trang sinh viên"}</h1>
      <p>Chức năng đang được phát triển.</p>
    </div>
  );
}


// ==========================================
// MAIN APP
// ==========================================
export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>

          {/* ================= LOGIN ================= */}
          <Route
            path="/login"
            element={<LoginRoute />}
          />
          <Route path="/register" element={<RegisterRoute />} />
          <Route path="/forgot-password" element={<ForgotPasswordRoute />} />

          {/* ================= DASHBOARD REDIRECT ================= */}
          <Route element={<ProtectedRoute />}>
            <Route
              path="/dashboard"
              element={<DashboardRedirect />}
            />
          </Route>

          {/* ================= ADMIN ROUTES ================= */}
          <Route
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]} />
            }
          >
            <Route
              path="/admin"
              element={<AdminLayout />}
            >
              <Route
                index
                element={<AdminDashboard />}
              />

              <Route
                path="users"
                element={<UserManagement />}
              />

              <Route
                path="students"
                element={<StudentManagement />}
              />

              <Route
                path="teachers"
                element={<TeacherManagement />}
              />

              <Route
                path="subjects"
                element={<SubjectManagement />}
              />

              <Route
                path="classes"
                element={<ClassManagement />}
              />

              <Route
                path="logs"
                element={<ActivityLogs />}
              />

              <Route
                path="profile"
                element={<ProfilePage />}
              />
            </Route>
          </Route>

          {/* ================= STUDENT ROUTES ================= */}
          <Route
            element={
              <ProtectedRoute allowedRoles={["STUDENT"]} />
            }
          >
            <Route
              path="/student"
              element={<StudentLayout />}
            >
              <Route
                index
                element={<StudentDashboard />}
              />

              <Route
                path="classes"
                element={<StudentClasses />}
              />

              <Route
                path="classes/:classId"
                element={<StudentClassDetail />}
              />

              <Route
                path="assignments"
                element={<StudentAssignments />}
              />

              <Route
                path="assignments/:assignmentId"
                element={<StudentAssignmentDetail />}
              />

              <Route
                path="exams"
                element={<StudentExams />}
              />

              <Route
                path="exams/:examId"
                element={<StudentExamIntro />}
              />

              <Route
                path="exams/:examId/attempt"
                element={<StudentExamAttempt />}
              />

              <Route
                path="results"
                element={<StudentResults />}
              />

              <Route
                path="results/:examId"
                element={<StudentExamResult />}
              />

              <Route
                path="notifications"
                element={<StudentPlaceholder />}
              />

              <Route
                path="profile"
                element={<ProfilePage />}
              />
            </Route>
          </Route>

          {/* ================= TEACHER ROUTES ================= */}
          <Route
            element={
              <ProtectedRoute allowedRoles={["TEACHER"]} />
            }
          >
            <Route
              path="/teacher"
              element={<TeacherLayout />}
            >
              <Route
                index
                element={<TeacherDashboard />}
              />

              <Route
                path="classes"
                element={<TeacherClasses />}
              />

              <Route
                path="assignments"
                element={<TeacherAssignments />}
              />

              <Route
                path="questions"
                element={<TeacherQuestions />}
              />

              <Route
                path="exams"
                element={<TeacherExams />}
              />

              <Route
                path="grading"
                element={<TeacherExamGrading />}
              />

              <Route
                path="statistics"
                element={<TeacherStatistics />}
              />

              <Route
                path="notifications"
                element={<TeacherNotifications />}
              />

              <Route
                path="profile"
                element={<ProfilePage />}
              />
            </Route>
          </Route>

          {/* ================= DEFAULT ROUTES ================= */}
          <Route
            path="/"
            element={<Navigate to="/dashboard" replace />}
          />

          <Route
            path="*"
            element={<Navigate to="/dashboard" replace />}
          />

        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
