import { useState, useRef, useEffect } from 'react';
import { X, CalendarDays, Upload, Trash2, FileText, ImageIcon, File, UserCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTaskContext } from '@/app/Providers/TaskContext';
import { useProjectStore } from '@/store/projectStore';
import { projectService, type ApiProject } from '@/services/project.service';
import { taskService } from '../services/task.service';
import api from '@/lib/axios';
import type { TaskStatus, TaskPriority } from '../types/types';

/* ── helpers ─────────────────────────────────────────────────────────────── */

const priorities: { value: TaskPriority; label: string; dot: string }[] = [
  { value: 'high',   label: 'High',   dot: 'bg-red-500'    },
  { value: 'medium', label: 'Medium', dot: 'bg-amber-400'  },
  { value: 'low',    label: 'Low',    dot: 'bg-zinc-500'   },
];

const statuses: { value: TaskStatus; label: string }[] = [
  { value: 'todo',        label: 'To Do'       },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'in_review',   label: 'In Review'   },
  { value: 'done',        label: 'Done'        },
];

type AttachedFile = { name: string; size: string; type: 'pdf' | 'image' | 'file'; file: File };
type Member = { id: string; name: string; avatar?: string | null; role?: string; inProject?: boolean };

function fileIcon(type: AttachedFile['type']) {
  if (type === 'pdf')   return <FileText  size={16} className='text-red-400'  />;
  if (type === 'image') return <ImageIcon size={16} className='text-orange-500 dark:text-orange-400' />;
  return                       <File      size={16} className='text-zinc-500' />;
}

function guessType(name: string): AttachedFile['type'] {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (['jpg','jpeg','png','gif','webp','svg'].includes(ext)) return 'image';
  if (ext === 'pdf') return 'pdf';
  return 'file';
}

function fmt(bytes: number) {
  if (bytes < 1024)         return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getInitials(name: string) {
  return name.split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase();
}

/* ── Component ───────────────────────────────────────────────────────────── */

export default function AddTaskModal() {
  const { addTaskOpen, closeAddTask, addTask } = useTaskContext();
  const activeProject = useProjectStore((s) => s.activeProject);
  const refreshProjects = useProjectStore((s) => s.refreshProjects);

  /* Form state */
  const [title,        setTitle]        = useState('');
  const [description,  setDescription]  = useState('');
  const [priority,     setPriority]     = useState<TaskPriority>('medium');
  const [status,       setStatus]       = useState<TaskStatus>('todo');
  const [dueDate,      setDueDate]      = useState('');
  const [assignedToId, setAssignedToId] = useState('');
  const [attachments,  setAttachments]  = useState<AttachedFile[]>([]);
  const [dragging,     setDragging]     = useState(false);
  const [saving,       setSaving]       = useState(false);

  /* Data */
  const [projects, setProjects] = useState<ApiProject[]>([]);
  const [projectId, setProjectId] = useState('');
  const [members,  setMembers]  = useState<Member[]>([]);

  const fileRef = useRef<HTMLInputElement>(null);

  /* Load projects + members when modal opens */
  useEffect(() => {
    if (!addTaskOpen) return;
    let cancelled = false;
    projectService.getProjects().then((res) => {
      if (cancelled) return;
      const projs = res.data.projects;
      setProjects(projs);
      if (projs.length > 0) {
        const preferred = activeProject && projs.some((p) => p.id === activeProject.id)
          ? activeProject.id
          : projs[0].id;
        setProjectId(preferred);
      }
    }).catch(() => toast.error('Could not load projects'));

    return () => {
      cancelled = true;
    };
  }, [addTaskOpen, activeProject?.id]);

  /* Load project members + eligible workspace members so admins can assign anyone. */
  useEffect(() => {
    if (!addTaskOpen || !projectId) {
      setMembers([]);
      setAssignedToId('');
      return;
    }

    let cancelled = false;
    setAssignedToId('');

    Promise.all([
      api.get<{ success: boolean; members: { user: Member }[] }>(`/projects/${projectId}/members`),
      projectService
        .getEligibleProjectMembers(projectId)
        .catch(() => ({ data: { members: [] as Member[] } })),
    ])
      .then(([projectRes, eligibleRes]) => {
        if (cancelled) return;
        const projectUsers = projectRes.data.members.map((m) => ({
          ...m.user,
          inProject: true,
        }));
        const seen = new Set(projectUsers.map((u) => u.id));
        const workspaceUsers = eligibleRes.data.members
          .filter((u) => !seen.has(u.id))
          .map((u) => ({ ...u, inProject: false }));

        setMembers([...projectUsers, ...workspaceUsers]);
      })
      .catch(() => {
        if (cancelled) return;
        setMembers([]);
        toast.error('Could not load project members');
      });

    return () => {
      cancelled = true;
    };
  }, [addTaskOpen, projectId]);


  if (!addTaskOpen) return null;

  /* File handling */
  const addFiles = (files: FileList | null) => {
    if (!files) return;
    setAttachments((prev) => [
      ...prev,
      ...Array.from(files).map((f) => ({
        name: f.name, size: fmt(f.size), type: guessType(f.name), file: f,
      })),
    ]);
  };

  const handleCreate = async () => {
    if (!title.trim() || !projectId) return;
    setSaving(true);
    try {
      const created = await addTask(projectId, {
        title:        title.trim(),
        description:  description.trim() || undefined,
        priority,
        status,
        dueDate:      dueDate || undefined,
        points:       0,
        assignedToId: assignedToId || undefined,
      });
      if (attachments.length > 0 && created?.id) {
        try {
          await taskService.uploadAttachments(
            created.id,
            attachments.map((a) => a.file)
          );
        } catch {
          toast.error('Task created, but attachment upload failed (only PDF, PNG, JPG, DOCX allowed).');
        }
      }
      const selectedAssignee = members.find((m) => m.id === assignedToId);
      if (selectedAssignee && selectedAssignee.inProject === false) {
        void refreshProjects();
      }
      toast.success('Task created');
      reset();
      closeAddTask();
    } catch (err: unknown) {
      toast.error(
        (err as { response?: { data?: { message?: string } } })
          ?.response?.data?.message ?? 'Failed to create task'
      );
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setTitle(''); setDescription(''); setPriority('medium');
    setStatus('todo'); setDueDate(''); setAttachments([]);
    setDragging(false); setAssignedToId('');
  };

  const handleClose = () => { reset(); closeAddTask(); };

  const inp = 'w-full rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-orange-600 focus:ring-2 focus:ring-orange-500/20';

  return (
    <div className='fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4'>
      <div className='flex w-full max-w-md flex-col rounded-t-2xl bg-zinc-900 shadow-2xl sm:rounded-2xl'>

        {/* Header */}
        <div className='flex items-center justify-between border-b border-zinc-700 px-6 py-4'>
          <h2 className='text-lg font-bold text-white'>Add Task</h2>
          <button onClick={handleClose} className='rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-700'>
            <X size={18} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className='max-h-[75vh] space-y-5 overflow-y-auto px-6 py-5'>

          {/* Project selector */}
          <div>
            <label className='mb-1.5 block text-sm font-semibold text-zinc-300'>Project</label>
            {projects.length === 0 ? (
              <p className='text-sm text-zinc-500'>No projects found. Ask an admin to create one.</p>
            ) : (
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className={inp}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            )}
          </div>

          {/* Title */}
          <div>
            <label className='mb-1.5 block text-sm font-semibold text-zinc-300'>Task title</label>
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder='e.g. Redesign onboarding flow'
              className={inp}
            />
          </div>

          {/* Description */}
          <div>
            <label className='mb-1.5 block text-sm font-semibold text-zinc-300'>Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder='What needs to happen here?'
              rows={3}
              className={`${inp} resize-none`}
            />
          </div>

          {/* Assign to */}
          <div>
            <label className='mb-1.5 block text-sm font-semibold text-zinc-300'>Assign to</label>
            {members.length === 0 ? (
              <p className='text-xs text-zinc-500'>No members in this project yet.</p>
            ) : (
              <div className='flex flex-wrap gap-2'>
                {/* Unassigned option */}
                <button
                  type='button'
                  onClick={() => setAssignedToId('')}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
                    assignedToId === ''
                      ? 'border-orange-600 bg-orange-500/10 text-orange-500 dark:text-orange-400'
                      : 'border-zinc-700 bg-zinc-800 text-zinc-400 hover:border-zinc-600'
                  }`}
                >
                  <UserCircle2 size={13} />
                  Unassigned
                </button>

                {members.map((m) => (
                  <button
                    key={m.id}
                    type='button'
                    title={
                      m.inProject === false
                        ? `${m.name} (workspace member — assigning adds them to this project)`
                        : m.name
                    }
                    onClick={() => setAssignedToId(m.id)}
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
                      assignedToId === m.id
                        ? 'border-orange-600 bg-orange-500/10 text-orange-500 dark:text-orange-400'
                        : 'border-zinc-700 bg-zinc-800 text-zinc-400 hover:border-zinc-600'
                    }`}
                  >
                    <span className='flex h-4 w-4 items-center justify-center rounded-full bg-orange-600 text-[9px] font-bold text-white'>
                      {getInitials(m.name)}
                    </span>
                    <span>{m.name.split(' ')[0]}</span>
                    {m.inProject === false && (
                      <span className='text-[10px] text-orange-400' aria-label='Adds to project'>+</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Due date */}
          <div>
            <label className='mb-1.5 block text-sm font-semibold text-zinc-300'>Due date</label>
            <div className='relative'>
              <CalendarDays size={15} className='absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500' />
              <input
                type='date'
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={`${inp} pl-9`}
              />
            </div>
          </div>

          {/* Priority */}
          <div>
            <label className='mb-2 block text-sm font-semibold text-zinc-300'>Priority</label>
            <div className='grid grid-cols-3 gap-2'>
              {priorities.map((p) => (
                <button
                  key={p.value}
                  type='button'
                  onClick={() => setPriority(p.value)}
                  className={`flex flex-col items-center gap-2 rounded-xl border-2 py-3 transition-all ${
                    priority === p.value
                      ? 'border-orange-600 bg-orange-500/10'
                      : 'border-zinc-700 bg-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  <span className={`h-3 w-3 rounded-full ${p.dot}`} />
                  <span className={`text-sm font-semibold ${priority === p.value ? 'text-white' : 'text-zinc-400'}`}>
                    {p.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Status */}
          <div>
            <label className='mb-2 block text-sm font-semibold text-zinc-300'>Status</label>
            <div className='flex flex-wrap gap-2'>
              {statuses.map((s) => (
                <button
                  key={s.value}
                  type='button'
                  onClick={() => setStatus(s.value)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                    status === s.value
                      ? 'bg-orange-600 text-white'
                      : 'border border-zinc-700 bg-zinc-800 text-zinc-400 hover:border-zinc-600'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Attachments */}
          <div>
            <label className='mb-2 block text-sm font-semibold text-zinc-300'>Attachments</label>
            <button
              type='button'
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
              className={`flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed py-6 transition-colors ${
                dragging ? 'border-orange-500 bg-orange-500/10' : 'border-zinc-700 hover:border-orange-500/50 hover:bg-zinc-800'
              }`}
            >
              <Upload size={22} className='text-orange-500 dark:text-orange-400' />
              <p className='text-sm'>
                <span className='font-semibold text-orange-500 dark:text-orange-400'>Click to upload</span>
                <span className='text-zinc-500'> or drag and drop</span>
              </p>
              <p className='text-xs text-zinc-500'>PDF, PNG, JPG — up to 10 MB each</p>
            </button>
            <input ref={fileRef} type='file' multiple className='hidden' onChange={(e) => addFiles(e.target.files)} />

            {attachments.length > 0 && (
              <div className='mt-2 space-y-2'>
                {attachments.map((f, i) => (
                  <div key={i} className='flex items-center justify-between rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2.5'>
                    <div className='flex items-center gap-2'>
                      {fileIcon(f.type)}
                      <div>
                        <p className='text-xs font-semibold text-zinc-300'>{f.name}</p>
                        <p className='text-[10px] text-zinc-500'>{f.size}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setAttachments((prev) => prev.filter((_, j) => j !== i))}
                      className='rounded p-1 text-zinc-600 hover:text-red-400'
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className='flex items-center justify-end gap-3 border-t border-zinc-700 px-6 py-4'>
          <button
            onClick={handleClose}
            className='rounded-xl border border-zinc-700 px-5 py-2.5 text-sm font-medium text-zinc-400 hover:bg-zinc-800'
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={!title.trim() || !projectId || saving}
            className='rounded-xl bg-orange-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-40'
          >
            {saving ? 'Creating…' : 'Create Task'}
          </button>
        </div>
      </div>
    </div>
  );
}
