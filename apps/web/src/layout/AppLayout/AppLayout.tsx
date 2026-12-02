import { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  X, LayoutDashboard, ClipboardList, ClipboardCheck, CalendarCheck, Trophy, Activity,
  Archive, Settings, LogOut, CircleHelp, Users, Building2,
} from 'lucide-react';

import type { AppLayoutProps } from './AppLayout.types';
import LogoPlaceholder from '@/components/ui/LogoPlaceholder';
import AppHeader    from './AppHeader';
import AddTaskModal from '@/features/tasks/components/AddTaskModal';
import PointsToast  from '@/features/shared/PointsToast';
import SupportModal from '@/features/shared/SupportModal';
import { useAuthStore }    from '@/store/authStore';
import { authService }     from '@/features/auth/services/auth.services';
import { useProjectStore } from '@/store/projectStore';
import ProjectSwitcher     from '@/features/projects/components/ProjectSwitcher';

const allNavItems = [
  { to: '/dashboard',    icon: LayoutDashboard, label: 'Dashboard',    adminOnly: false },
  { to: '/tasks',        icon: ClipboardList,   label: 'All Tasks',    adminOnly: false },
  { to: '/my-tasks',     icon: CalendarCheck,   label: 'My Tasks',     adminOnly: false },
  { to: '/members',      icon: Users,           label: 'Members',      adminOnly: false },
  { to: '/leaderboard',  icon: Trophy,          label: 'Leaderboard',  adminOnly: false },
  { to: '/activity',     icon: Activity,        label: 'Activity',     adminOnly: false },
  { to: '/admin/reviews', icon: ClipboardCheck,  label: 'Review Queue', adminOnly: true },
  { to: '/organisation', icon: Building2,       label: 'Admin',        adminOnly: true  },
  { to: '/archived',     icon: Archive,         label: 'Archived',     adminOnly: false },
];

function SidebarContent({ onClose, onSupport }: { onClose?: () => void; onSupport: () => void }) {
  const navigate  = useNavigate();
  const { user, refreshToken, clearAuth } = useAuthStore();
  const isAdmin   = user?.systemRole === 'admin';
  const fetchProjects = useProjectStore((s) => s.fetchProjects);

  useEffect(() => { fetchProjects(); }, [fetchProjects]);

  const navItems = allNavItems.filter((item) => !item.adminOnly || isAdmin);

  const handleLogout = async () => {
    try {
      if (refreshToken) await authService.logout(refreshToken);
    } catch {
      // If API fails, still clear locally
    } finally {
      clearAuth();
      navigate('/login');
    }
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-150 ${
      isActive
        ? 'bg-orange-500/10 text-orange-500 dark:text-orange-400 shadow-sm shadow-orange-500/10'
        : 'text-zinc-400 hover:bg-orange-50 dark:hover:bg-orange-900/20 hover:text-white'
    }`;

  return (
    <div className='flex h-full min-h-0 flex-col bg-zinc-900'>
      {/* Logo */}
      <div className='flex h-16 shrink-0 items-center justify-between border-b border-white/5 px-5 lg:h-20'>
        <LogoPlaceholder />
        {onClose && (
          <button
            onClick={onClose}
            aria-label='Close navigation menu'
            className='flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 lg:hidden'
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Project Switcher */}
      <div className='shrink-0 border-b border-white/5 py-2.5 lg:py-3'>
        <ProjectSwitcher />
      </div>

      {/* Nav */}
      <nav className='min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-3 py-3 lg:py-5'>
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} className={linkClass} onClick={onClose}>
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Bottom */}
      <div className='shrink-0 space-y-0.5 border-t border-white/5 px-3 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:py-4'>
        <NavLink to='/settings' className={linkClass} onClick={onClose}>
          <Settings size={18} />
          Settings
        </NavLink>

        <button
          type='button'
          onClick={() => { onSupport(); onClose?.(); }}
          className='flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-400 hover:bg-white/5 hover:text-white'
        >
          <CircleHelp size={18} />
          Support
        </button>

        <button
          onClick={handleLogout}
          className='flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-red-400 hover:bg-red-500/10 hover:text-red-300'
        >
          <LogOut size={18} />
          Logout
        </button>
      </div>
    </div>
  );
}

export default function AppLayout({ children }: AppLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  return (
    <div className='flex min-h-dvh bg-zinc-950 text-zinc-100'>

      {/* ── DESKTOP SIDEBAR ─── */}
      <aside className='fixed left-0 top-0 hidden h-dvh w-64 flex-col lg:flex'>
        <SidebarContent onSupport={() => setSupportOpen(true)} />
      </aside>

      {/* ── MOBILE OVERLAY ─── */}
      {sidebarOpen && (
        <div
          className='fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden'
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── MOBILE DRAWER ─── */}
      <aside
        className={`fixed left-0 top-0 bottom-0 z-50 flex h-dvh max-h-dvh w-64 flex-col overflow-hidden transition-transform duration-300 lg:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <SidebarContent onClose={() => setSidebarOpen(false)} onSupport={() => setSupportOpen(true)} />
      </aside>

      {/* ── MAIN ─── */}
      <div className='flex min-w-0 flex-1 flex-col lg:ml-64'>
        <AppHeader onMenuClick={() => setSidebarOpen(true)} />
        <main className='mt-16 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 lg:mt-20 lg:p-8'>
          {children}
        </main>
      </div>

      {/* ── GLOBAL MODALS & TOASTS ── */}
      <AddTaskModal />
      <PointsToast />
      <SupportModal open={supportOpen} onClose={() => setSupportOpen(false)} />
    </div>
  );
}
