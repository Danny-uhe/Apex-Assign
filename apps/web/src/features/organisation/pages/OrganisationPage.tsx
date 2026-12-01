import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Users, FolderOpen, CheckSquare, TrendingUp, Mail, Crown, Loader2, Search, Trash2, Send, X, ArrowUpRight, ClipboardList, UserCog, ClipboardCheck } from 'lucide-react';
import AppLayout from '@/layout/AppLayout';
import { useAuthStore } from '@/store/authStore';
import api from '@/lib/axios';
import toast from 'react-hot-toast';

interface OrgStats {
  totalUsers: number;
  totalProjects: number;
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
}

interface OrgMember {
  id: string;
  name: string;
  email: string;
  systemRole: 'admin' | 'member';
  isActive: boolean;
  avatar?: string | null;
  position?: string | null;
  points: number;
  isOnline: boolean;
}

const COLORS = ['bg-orange-600','bg-purple-500','bg-green-500','bg-orange-500','bg-pink-500','bg-teal-500'];
function avatarColor(id: string) {
  const s = id.split('').reduce((a,c) => a + c.charCodeAt(0), 0);
  return COLORS[s % COLORS.length];
}
function getInitials(name: string) {
  return name.split(' ').slice(0,2).map(n=>n[0]).join('').toUpperCase();
}

export default function OrganisationPage() {
  const currentUser = useAuthStore((s) => s.user);
  const isAdmin     = currentUser?.systemRole === 'admin';

  const [stats,    setStats]    = useState<OrgStats | null>(null);
  const [members,  setMembers]  = useState<OrgMember[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState('');

  // Invite modal
  const [showInvite,  setShowInvite]  = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName,  setInviteName]  = useState('');
  const [inviteRole,  setInviteRole]  = useState<'member'|'admin'>('member');
  const [inviting,    setInviting]    = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.get<{ success: boolean; stats: OrgStats }>('/organisation/stats'),
      api.get<{ success: boolean; members: OrgMember[] }>('/organisation/members'),
    ]).then(([s, m]) => {
      setStats(s.data.stats);
      setMembers(m.data.members);
    }).catch(() => toast.error('Failed to load organisation data'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleRemove = async (userId: string, name: string) => {
    if (!confirm(`Remove ${name} from the organisation?`)) return;
    try {
      await api.delete(`/organisation/members/${userId}`);
      toast.success(`${name} removed`);
      setMembers((prev) => prev.filter((m) => m.id !== userId));
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg ?? 'Failed to remove member');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteName.trim()) return;
    setInviting(true);
    try {
      await api.post('/invitations', { email: inviteEmail.trim(), name: inviteName.trim(), systemRole: inviteRole });
      toast.success(`Invite sent to ${inviteEmail}`);
      setShowInvite(false);
      setInviteEmail(''); setInviteName(''); setInviteRole('member');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg ?? 'Failed to send invite');
    } finally {
      setInviting(false);
    }
  };

  const filtered = members.filter((m) =>
    m.name.toLowerCase().includes(search.toLowerCase()) ||
    m.email.toLowerCase().includes(search.toLowerCase())
  );

  const inp = 'w-full rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-orange-600 focus:ring-2 focus:ring-orange-500/20';

  return (
    <AppLayout>
      <div className='space-y-6'>

        {/* Header */}
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div>
            <h1 className='text-xl font-bold text-white sm:text-2xl'>Admin workspace</h1>
            <p className='mt-0.5 text-sm text-zinc-400'>Manage your team, projects, and task approvals</p>
          </div>
          {isAdmin && (
            <button
              onClick={() => setShowInvite(true)}
              className='flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700'
            >
              <Send size={15} />
              Invite Member
            </button>
          )}
        </div>

        {/* Stats */}
        {loading ? (
          <div className='flex justify-center py-10'><Loader2 size={24} className='animate-spin text-orange-600' /></div>
        ) : (
          <>
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4'>
              {[
                { icon: Users,       label: 'Members',     value: stats?.totalUsers ?? 0,           color: 'text-orange-500 dark:text-orange-400',   bg: 'bg-orange-500/10'   },
                { icon: FolderOpen,  label: 'Projects',    value: stats?.totalProjects ?? 0,         color: 'text-purple-400', bg: 'bg-purple-500/10' },
                { icon: CheckSquare, label: 'Tasks Done',  value: stats?.completedTasks ?? 0,        color: 'text-green-400',  bg: 'bg-green-500/10'  },
                { icon: TrendingUp,  label: 'Completion',  value: `${stats?.completionRate ?? 0}%`,  color: 'text-amber-400',  bg: 'bg-amber-500/10'  },
              ].map(({ icon: Icon, label, value, color, bg }) => (
                <div key={label} className='rounded-2xl border border-zinc-700 bg-zinc-900 p-5 shadow-sm'>
                  <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${bg}`}>
                    <Icon size={20} className={color} />
                  </div>
                  <p className={`text-2xl font-bold ${color}`}>{value}</p>
                  <p className='mt-0.5 text-sm text-zinc-400'>{label}</p>
                </div>
              ))}
            </div>

            <section aria-labelledby='admin-actions-title' className='space-y-3'>
              <h2 id='admin-actions-title' className='text-base font-semibold text-white'>Workspace management</h2>
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
                {[
                  {
                    to: '/members',
                    icon: UserCog,
                    title: 'Members & roles',
                    description: 'Invite teammates and manage access.',
                  },
                  {
                    to: '/dashboard',
                    icon: FolderOpen,
                    title: 'Projects',
                    description: 'Create projects and manage project teams.',
                  },
                  {
                    to: '/tasks',
                    icon: ClipboardList,
                    title: 'Tasks & approvals',
                    description: 'Assign work and review submitted tasks.',
                  },
                  {
                    to: '/admin/reviews',
                    icon: ClipboardCheck,
                    title: 'Review queue',
                    description: 'Review submissions and send decisions.',
                  },
                ].map(({ to, icon: Icon, title, description }) => (
                  <Link
                    key={to}
                    to={to}
                    className='group flex items-start gap-3 rounded-2xl border border-zinc-700 bg-zinc-900 p-4 transition hover:border-orange-500/50 hover:bg-zinc-800'
                  >
                    <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/10 text-orange-400'>
                      <Icon size={19} />
                    </span>
                    <span className='min-w-0 flex-1'>
                      <span className='flex items-center justify-between gap-2 text-sm font-semibold text-white'>
                        {title}
                        <ArrowUpRight size={15} className='shrink-0 text-zinc-500 transition group-hover:text-orange-400' />
                      </span>
                      <span className='mt-1 block text-xs leading-5 text-zinc-400'>{description}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            {/* Members list */}
            <div className='rounded-2xl border border-zinc-700 bg-zinc-900 shadow-sm'>
              <div className='border-b border-zinc-700 px-4 py-4 sm:px-6'>
                <div className='flex items-center gap-3'>
                  <div className='relative flex-1'>
                    <Search size={14} className='absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500' />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder='Search members…'
                      className='w-full rounded-xl border border-zinc-700 bg-zinc-800 py-2 pl-9 pr-4 text-sm text-white placeholder-zinc-500 outline-none focus:border-orange-600 focus:ring-2 focus:ring-orange-500/20'
                    />
                  </div>
                </div>
              </div>

              <div className='divide-y divide-zinc-700'>
                {filtered.length === 0 ? (
                  <div className='flex flex-col items-center py-12 text-zinc-500'>
                    <Users size={32} className='mb-3 opacity-30' />
                    <p className='text-sm font-medium'>No members found</p>
                  </div>
                ) : (
                  filtered.map((m) => (
                    <div key={m.id} className='flex items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-4'>
                      {/* Avatar */}
                      <div className='relative'>
                        <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${avatarColor(m.id)}`}>
                          {getInitials(m.name)}
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-zinc-900 ${m.isOnline ? 'bg-green-400' : 'bg-zinc-600'}`} />
                      </div>

                      {/* Info */}
                      <div className='min-w-0 flex-1'>
                        <div className='flex items-center gap-2'>
                          <p className='truncate text-sm font-semibold text-white'>
                            {m.name}
                            {m.id === currentUser?.id && (
                              <span className='ml-1.5 text-xs font-normal text-zinc-500'>(You)</span>
                            )}
                          </p>
                          {m.systemRole === 'admin' && (
                            <span className='flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-400'>
                              <Crown size={9} /> Admin
                            </span>
                          )}
                        </div>
                        <div className='mt-0.5 flex items-center gap-1 text-xs text-zinc-500'>
                          <Mail size={11} />
                          <span className='truncate'>{m.email}</span>
                        </div>
                      </div>

                      {/* Points */}
                      <div className='hidden text-right sm:block'>
                        <p className='text-sm font-bold text-purple-400'>{m.points.toLocaleString()}</p>
                        <p className='text-xs text-zinc-500'>points</p>
                      </div>

                      {/* Status */}
                      <span className={`hidden rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex ${
                        m.isActive ? 'bg-green-500/10 text-green-400' : 'bg-zinc-700 text-zinc-400'
                      }`}>
                        {m.isActive ? 'Active' : 'Inactive'}
                      </span>

                      {/* Remove */}
                      {isAdmin && m.id !== currentUser?.id && (
                        <button
                          onClick={() => handleRemove(m.id, m.name)}
                          className='rounded-lg p-2 text-zinc-600 hover:bg-red-500/10 hover:text-red-400'
                          title='Remove member'
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Invite Modal */}
      {showInvite && (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4'>
          <div className='w-full max-w-md rounded-2xl bg-zinc-900 shadow-2xl'>
            <div className='flex items-center justify-between border-b border-zinc-700 px-6 py-4'>
              <div>
                <h2 className='text-base font-bold text-white'>Invite Team Member</h2>
                <p className='text-xs text-zinc-400'>An email with a sign-up link will be sent</p>
              </div>
              <button onClick={() => setShowInvite(false)} className='rounded-lg p-1 text-zinc-500 hover:bg-zinc-700'>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleInvite} className='space-y-4 px-6 py-5'>
              <div>
                <label className='mb-1.5 block text-sm font-medium text-zinc-300'>Full Name</label>
                <input value={inviteName} onChange={(e) => setInviteName(e.target.value)} placeholder='Danny' className={inp} required />
              </div>
              <div>
                <label className='mb-1.5 block text-sm font-medium text-zinc-300'>Email address</label>
                <input type='email' value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder='danny@example.com' className={inp} required />
              </div>
              <div>
                <label className='mb-1.5 block text-sm font-medium text-zinc-300'>Role</label>
                <div className='grid grid-cols-2 gap-2'>
                  {(['member','admin'] as const).map((r) => (
                    <button key={r} type='button' onClick={() => setInviteRole(r)}
                      className={`rounded-xl border-2 py-2.5 text-sm font-medium transition-all ${
                        inviteRole === r ? 'border-orange-600 bg-orange-500/10 text-orange-500 dark:text-orange-400' : 'border-zinc-700 text-zinc-400 hover:border-zinc-600'
                      }`}>
                      {r === 'admin' ? 'Admin — full access' : 'Member — can view & work on tasks'}
                    </button>
                  ))}
                </div>
              </div>

              <button type='submit' disabled={inviting || !inviteEmail.trim() || !inviteName.trim()}
                className='flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50'>
                {inviting ? <Loader2 size={15} className='animate-spin' /> : <Send size={15} />}
                Send Invite
              </button>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
