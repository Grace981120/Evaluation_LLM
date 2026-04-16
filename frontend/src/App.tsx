import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./Layout";
import { Dashboard } from "./pages/Dashboard";
import { DimensionsPage } from "./pages/DimensionsPage";
import { CoursesLayout } from "./pages/courses/CoursesLayout";
import { CoursesListPage } from "./pages/courses/CoursesListPage";
import { CourseImportPage } from "./pages/courses/CourseImportPage";
import { LessonWorkspacePage } from "./pages/courses/LessonWorkspacePage";
import { EvalPage } from "./pages/EvalPage";
import { EvalDetailPage } from "./pages/EvalDetailPage";

export default function App() {
  return (
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true,
      }}
    >
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/dimensions" element={<DimensionsPage />} />
          <Route path="/courses" element={<CoursesLayout />}>
            <Route index element={<CoursesListPage />} />
            <Route path="import" element={<CourseImportPage />} />
            <Route path="lessons/:lessonId" element={<LessonWorkspacePage />} />
          </Route>
          <Route path="/import" element={<Navigate to="/courses/import" replace />} />
          <Route path="/standard-lab" element={<Navigate to="/courses" replace />} />
          <Route path="/eval" element={<EvalPage />} />
          <Route path="/eval/:runId" element={<EvalDetailPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
