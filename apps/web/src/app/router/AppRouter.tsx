import { lazy, Suspense } from 'react';
import { createBrowserRouter, Outlet, RouterProvider, useRouteError } from 'react-router-dom';
import { Loader2, RefreshCw } from 'lucide-react';

import ProtectedRoute from './ProtectedRoute';
import AdminRoute     from './AdminRoute';

// Auth pages (public)
const LoginPage          = lazy(() => import('@/features/auth/pages/LoginPage'));
const ForgotPasswordPage = lazy(() => import('@/features/auth/pages/ForgotPasswordPage'));
const ResetPasswordPage  = lazy(() => import('@/features/auth/pages/ResetPasswordPage'));
const AcceptInvitePage   = lazy(() => import('@/features/auth/pages/AcceptInvitePage'));

// App pages (require login)
const DashboardPage    = lazy(() => import('@/features/dashboard/pages/DashboardPage'));
const TasksPage        = lazy(() => import('@/features/tasks/pages/TasksPage'));
const TaskReviewQueuePage = lazy(() => import('@/features/tasks/pages/TaskReviewQueuePage'));
const MyTasksPage      = lazy(() => import('@/features/my-tasks/pages/MyTasksPage'));
const LeaderboardPage  = lazy(() => import('@/features/leaderboard/pages/LeaderBoardPage'));
const ActivityPage     = lazy(() => import('@/features/activity/pages/ActivityPage'));
const ArchivedPage     = lazy(() => import('@/features/archived/pages/ArchivedPage'));
const SettingsPage     = lazy(() => import('@/features/settings/pages/SettingsPage'));
const MembersPage      = lazy(() => import('@/features/members/pages/MembersPage'));
const UserProfilePage  = lazy(() => import('@/features/profile/pages/UserProfilePage'));

// Admin-only pages
const OrganisationPage = lazy(() => import('@/features/organisation/pages/OrganisationPage'));

const NotFoundPage = lazy(() => import('@/features/shared/NotFoundPage'));

function PageLoader() {
  return (
    <div className='flex min-h-dvh items-center justify-center bg-zinc-950'>
      <Loader2 size={28} className='animate-spin text-orange-600' />
    </div>
  );
}

function RouteLoadError() {
  const error = useRouteError();
  console.error('Application route failed to load:', error);

  return (
    <main className='flex min-h-dvh items-center justify-center bg-zinc-950 px-5 text-zinc-100'>
      <div role='alert' className='w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center shadow-xl'>
        <h1 className='text-xl font-bold'>This page couldn’t load</h1>
        <p className='mt-2 text-sm leading-6 text-zinc-400'>
          Check your connection and try again. This can also happen briefly while an update is being deployed.
        </p>
        <button
          type='button'
          onClick={() => window.location.reload()}
          className='mt-5 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-700'
        >
          <RefreshCw size={15} />
          Reload page
        </button>
      </div>
    </main>
  );
}

// Normalize accidental consecutive slashes (e.g. `//invite/:token` from trailing slashes)
if (typeof window !== 'undefined' && /\/{2,}/.test(window.location.pathname)) {
  const normalizedPath = window.location.pathname.replace(/\/{2,}/g, '/');
  window.history.replaceState(
    null,
    '',
    `${normalizedPath}${window.location.search}${window.location.hash}`,
  );
}

const router = createBrowserRouter([
  {
    element: <Outlet />,
    errorElement: <RouteLoadError />,
    children: [
      {
        path: '/',
        children: [
          { index: true, element: <LoginPage /> },
          { path: 'login', element: <LoginPage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
          { path: 'reset-password/:token', element: <ResetPasswordPage /> },
          { path: 'invite/:token', element: <AcceptInvitePage /> },
          {
            element: <ProtectedRoute />,
            children: [
              { path: 'dashboard', element: <DashboardPage /> },
              { path: 'tasks', element: <TasksPage /> },
              { path: 'my-tasks', element: <MyTasksPage /> },
              { path: 'leaderboard', element: <LeaderboardPage /> },
              { path: 'activity', element: <ActivityPage /> },
              { path: 'archived', element: <ArchivedPage /> },
              { path: 'settings', element: <SettingsPage /> },
              { path: 'members', element: <MembersPage /> },
              { path: 'profile/:id', element: <UserProfilePage /> },
              {
                element: <AdminRoute />,
                children: [
                  { path: 'organisation', element: <OrganisationPage /> },
                  { path: 'admin/reviews', element: <TaskReviewQueuePage /> },
                ],
              },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);

export default function AppRouter() {
  return (
    <Suspense fallback={<PageLoader />}>
      <RouterProvider router={router} />
    </Suspense>
  );
}
