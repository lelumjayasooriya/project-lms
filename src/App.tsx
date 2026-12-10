import { lazy, useEffect } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { BareShell, DashboardShell, SiteShell } from './components/layout/Shell'
import { GuestOnly, Protected } from './components/layout/Protected'
import { initAnalytics } from './lib/firebase'

/* Public */
const Home = lazy(() => import('./pages/Home'))
const Catalog = lazy(() => import('./pages/Catalog'))
const CourseDetail = lazy(() => import('./pages/CourseDetail'))
const Instructors = lazy(() => import('./pages/Instructors'))
const InstructorProfile = lazy(() => import('./pages/InstructorProfile'))
const NotFound = lazy(() => import('./pages/NotFound'))
const Help = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Help })))
const Terms = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Terms })))
const Privacy = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })))

/* Auth */
const Login = lazy(() => import('./pages/auth/Login'))
const Signup = lazy(() => import('./pages/auth/Signup'))
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'))
const AdminLogin = lazy(() => import('./pages/auth/AdminLogin'))
const AccountSettings = lazy(() => import('./pages/AccountSettings'))

/* Learning */
const Player = lazy(() => import('./pages/Player'))
const Checkout = lazy(() => import('./pages/Checkout'))
const Certificate = lazy(() => import('./pages/Certificate'))
const Messages = lazy(() => import('./pages/Messages'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Coupons = lazy(() => import('./pages/Coupons'))

/* Student */
const StudentDashboard = lazy(() => import('./pages/student/Dashboard'))
const MyInstructors = lazy(() => import('./pages/student/MyInstructors'))
const PointsPage = lazy(() => import('./pages/student/Points'))
const Purchases = lazy(() => import('./pages/student/Purchases'))
const Certificates = lazy(() => import('./pages/student/Certificates'))
const Wishlist = lazy(() => import('./pages/student/Wishlist'))
const Grades = lazy(() => import('./pages/student/Grades'))
const Schedule = lazy(() => import('./pages/student/Schedule'))

/* Instructor */
const InstructorDashboard = lazy(() => import('./pages/instructor/Dashboard'))
const InstructorCourses = lazy(() => import('./pages/instructor/Courses'))
const CourseBuilder = lazy(() => import('./pages/instructor/CourseBuilder'))
const InstructorStudents = lazy(() => import('./pages/instructor/Students'))
const Earnings = lazy(() => import('./pages/instructor/Earnings'))
const InstructorReviews = lazy(() => import('./pages/instructor/Reviews'))
const Assessments = lazy(() => import('./pages/instructor/Assessments'))
const InstructorQuestions = lazy(() => import('./pages/instructor/Questions'))
const Announcements = lazy(() => import('./pages/instructor/Announcements'))
const LiveClasses = lazy(() => import('./pages/instructor/LiveClasses'))

/* Admin */
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'))
const AdminUsers = lazy(() => import('./pages/admin/Users'))
const AdminCourses = lazy(() => import('./pages/admin/Courses'))
const AdminReviews = lazy(() => import('./pages/admin/Reviews'))
const AdminLoyalty = lazy(() => import('./pages/admin/Loyalty'))
const AdminTransactions = lazy(() => import('./pages/admin/Transactions'))
const AdminSettings = lazy(() => import('./pages/admin/Settings'))
const AdminEnrollments = lazy(() => import('./pages/admin/Enrollments'))
const AdminPayouts = lazy(() => import('./pages/admin/Payouts'))

export default function App() {
  useEffect(() => {
    initAnalytics()
  }, [])

  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            {/* Public site */}
            <Route element={<SiteShell />}>
              <Route path="/" element={<Home />} />
              <Route path="/courses" element={<Catalog />} />
              <Route path="/courses/:courseId" element={<CourseDetail />} />
              <Route path="/instructors" element={<Instructors />} />
              <Route path="/instructors/:instructorId" element={<InstructorProfile />} />
              <Route path="/certificates/:enrollmentId" element={<Certificate />} />
              <Route path="/help" element={<Help />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />

              <Route
                path="/login"
                element={
                  <GuestOnly>
                    <Login />
                  </GuestOnly>
                }
              />
              <Route
                path="/signup"
                element={
                  <GuestOnly>
                    <Signup />
                  </GuestOnly>
                }
              />
              <Route
                path="/admin/login"
                element={
                  <GuestOnly>
                    <AdminLogin />
                  </GuestOnly>
                }
              />

              <Route
                path="/checkout/:courseId"
                element={
                  <Protected allow={['student']}>
                    <Checkout />
                  </Protected>
                }
              />

              <Route path="*" element={<NotFound />} />
            </Route>

            {/* Immersive: player and chat */}
            <Route element={<BareShell />}>
              <Route
                path="/learn/:courseId/player"
                element={
                  <Protected allow={['student', 'instructor', 'admin']}>
                    <Player />
                  </Protected>
                }
              />
              <Route
                path="/messages"
                element={
                  <Protected>
                    <Messages />
                  </Protected>
                }
              />
              <Route
                path="/messages/:conversationId"
                element={
                  <Protected>
                    <Messages />
                  </Protected>
                }
              />
            </Route>

            {/* Dashboards */}
            <Route
              element={
                <Protected>
                  <DashboardShell />
                </Protected>
              }
            >
              <Route path="/settings" element={<AccountSettings />} />
              <Route path="/notifications" element={<Notifications />} />

              <Route
                element={
                  <Protected allow={['student']}>
                    <Outlet />
                  </Protected>
                }
              >
                <Route path="/learn/wishlist" element={<Wishlist />} />
                <Route path="/learn/grades" element={<Grades />} />
                <Route path="/learn/schedule" element={<Schedule />} />
              </Route>

              <Route
                element={
                  <Protected allow={['instructor']}>
                    <Outlet />
                  </Protected>
                }
              >
                <Route path="/teach/assessments" element={<Assessments />} />
                <Route path="/teach/questions" element={<InstructorQuestions />} />
                <Route path="/teach/announcements" element={<Announcements />} />
                <Route path="/teach/live" element={<LiveClasses />} />
                <Route path="/teach/coupons" element={<Coupons />} />
              </Route>

              <Route
                element={
                  <Protected allow={['admin']}>
                    <Outlet />
                  </Protected>
                }
              >
                <Route path="/admin/enrollments" element={<AdminEnrollments />} />
                <Route path="/admin/payouts" element={<AdminPayouts />} />
                <Route path="/admin/coupons" element={<Coupons />} />
              </Route>

              <Route
                path="/learn"
                element={
                  <Protected allow={['student']}>
                    <StudentDashboard />
                  </Protected>
                }
              />
              <Route
                path="/learn/instructors"
                element={
                  <Protected allow={['student']}>
                    <MyInstructors />
                  </Protected>
                }
              />
              <Route
                path="/learn/points"
                element={
                  <Protected allow={['student']}>
                    <PointsPage />
                  </Protected>
                }
              />
              <Route
                path="/learn/purchases"
                element={
                  <Protected allow={['student']}>
                    <Purchases />
                  </Protected>
                }
              />
              <Route
                path="/learn/certificates"
                element={
                  <Protected allow={['student']}>
                    <Certificates />
                  </Protected>
                }
              />

              <Route
                path="/teach"
                element={
                  <Protected allow={['instructor']}>
                    <InstructorDashboard />
                  </Protected>
                }
              />
              <Route
                path="/teach/courses"
                element={
                  <Protected allow={['instructor']}>
                    <InstructorCourses />
                  </Protected>
                }
              />
              <Route
                path="/teach/courses/new"
                element={
                  <Protected allow={['instructor']}>
                    <CourseBuilder />
                  </Protected>
                }
              />
              <Route
                path="/teach/courses/:courseId/edit"
                element={
                  <Protected allow={['instructor']}>
                    <CourseBuilder />
                  </Protected>
                }
              />
              <Route
                path="/teach/students"
                element={
                  <Protected allow={['instructor']}>
                    <InstructorStudents />
                  </Protected>
                }
              />
              <Route
                path="/teach/earnings"
                element={
                  <Protected allow={['instructor']}>
                    <Earnings />
                  </Protected>
                }
              />
              <Route
                path="/teach/reviews"
                element={
                  <Protected allow={['instructor']}>
                    <InstructorReviews />
                  </Protected>
                }
              />

              <Route
                path="/admin"
                element={
                  <Protected allow={['admin']}>
                    <AdminDashboard />
                  </Protected>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <Protected allow={['admin']}>
                    <AdminUsers />
                  </Protected>
                }
              />
              <Route
                path="/admin/courses"
                element={
                  <Protected allow={['admin']}>
                    <AdminCourses />
                  </Protected>
                }
              />
              <Route
                path="/admin/reviews"
                element={
                  <Protected allow={['admin']}>
                    <AdminReviews />
                  </Protected>
                }
              />
              <Route
                path="/admin/loyalty"
                element={
                  <Protected allow={['admin']}>
                    <AdminLoyalty />
                  </Protected>
                }
              />
              <Route
                path="/admin/transactions"
                element={
                  <Protected allow={['admin']}>
                    <AdminTransactions />
                  </Protected>
                }
              />
              <Route
                path="/admin/settings"
                element={
                  <Protected allow={['admin']}>
                    <AdminSettings />
                  </Protected>
                }
              />
            </Route>

            <Route path="/dashboard" element={<Navigate to="/learn" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
