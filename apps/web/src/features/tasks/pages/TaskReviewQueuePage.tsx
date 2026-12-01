import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, CheckCircle2, Clock3, Download, FileText, Loader2, MessageSquare, RefreshCw, RotateCcw, X } from 'lucide-react';
import toast from 'react-hot-toast';

import AppLayout from '@/layout/AppLayout';
import { taskService } from '../services/task.service';
import type { ReviewQueueTask } from '../services/task.service';
import { useTaskContext } from '@/app/Providers/TaskContext';

function timeWaiting(date: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60_000));
  if (minutes < 60) return `${minutes}m waiting`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h waiting`;
  return `${Math.floor(hours / 24)}d waiting`;
}

function errorMessage(error: unknown, fallback: string) {
  const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
  return message ?? fallback;
}

export default function TaskReviewQueuePage() {
  const { refetch: refetchTasks } = useTaskContext();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [requestingChanges, setRequestingChanges] = useState(false);
  const [savingDecision, setSavingDecision] = useState(false);

  const queueQuery = useQuery({
    queryKey: ['task-review-queue'],
    queryFn: async () => (await taskService.getReviewQueue()).data.tasks,
  });
  const tasks: ReviewQueueTask[] = queueQuery.data ?? [];
  const selectedIdIsPresent = selectedId === null || tasks.some((task) => task.id === selectedId);

  const selectedTask = selectedIdIsPresent
    ? tasks.find((task) => task.id === selectedId) ?? null
    : null;

  const submitDecision = async (decision: 'approved' | 'changes_requested') => {
    if (!selectedTask || savingDecision) return;
    const trimmedFeedback = feedback.trim();
    if (decision === 'changes_requested' && !trimmedFeedback) {
      toast.error('Add feedback before requesting changes.');
      return;
    }

    setSavingDecision(true);
    try {
      await taskService.reviewTask(selectedTask.id, {
        decision,
        ...(decision === 'changes_requested' ? { feedback: trimmedFeedback } : {}),
      });
      toast.success(decision === 'approved' ? 'Task approved.' : 'Changes requested and member notified.');
      setSelectedId(null);
      setFeedback('');
      setRequestingChanges(false);
      refetchTasks();
      void queueQuery.refetch();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not submit the review.'));
    } finally {
      setSavingDecision(false);
    }
  };

  return (
    <AppLayout>
      <div className='mx-auto max-w-5xl space-y-6'>
        <header className='flex flex-wrap items-start justify-between gap-3'>
          <div>
            <h1 className='text-xl font-bold text-white sm:text-2xl'>Task review queue</h1>
            <p className='mt-1 text-sm text-zinc-400'>Review submitted work in projects you belong to, approve it, or send it back with clear feedback.</p>
          </div>
          <button
            type='button'
            onClick={() => void queueQuery.refetch()}
            disabled={queueQuery.isFetching}
            className='inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50'
          >
            <RefreshCw size={15} className={queueQuery.isFetching ? 'animate-spin' : ''} />
            Refresh
          </button>
        </header>

        <div className='flex items-center gap-3 rounded-2xl border border-orange-500/20 bg-orange-500/5 p-4'>
          <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/10 text-orange-400'>
            <Clock3 size={19} />
          </span>
          <div>
            <p className='text-sm font-semibold text-white'>{tasks.length} {tasks.length === 1 ? 'task' : 'tasks'} waiting</p>
            <p className='text-xs text-zinc-400'>Oldest submissions appear first. Review actions notify the assigned member.</p>
          </div>
        </div>

        {queueQuery.isPending ? (
          <div className='flex justify-center py-16 text-orange-500'>
            <Loader2 size={26} className='animate-spin' />
          </div>
        ) : queueQuery.isError ? (
          <div role='alert' className='rounded-2xl border border-red-500/20 bg-red-500/5 p-5'>
            <p className='text-sm text-red-300'>{errorMessage(queueQuery.error, 'Could not load the review queue.')}</p>
            <button type='button' onClick={() => void queueQuery.refetch()} className='mt-3 text-sm font-semibold text-orange-400 hover:underline'>
              Try again
            </button>
          </div>
        ) : tasks.length === 0 ? (
          <div className='flex flex-col items-center rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/50 px-5 py-14 text-center'>
            <CheckCircle2 size={34} className='mb-3 text-green-500' />
            <h2 className='font-semibold text-white'>You’re all caught up</h2>
            <p className='mt-1 text-sm text-zinc-400'>Submitted tasks will appear here when they’re ready for review.</p>
          </div>
        ) : (
          <div className='space-y-3'>
            {tasks.map((task) => {
              const submittedAt = task.reviewSubmittedAt ?? task.updatedAt;
              const isSelected = selectedId === task.id;
              return (
                <article key={task.id} className={`overflow-hidden rounded-2xl border bg-zinc-900 transition ${isSelected ? 'border-orange-500/50' : 'border-zinc-700'}`}>
                  <button
                    type='button'
                    onClick={() => {
                      setSelectedId(isSelected ? null : task.id);
                      setRequestingChanges(false);
                      setFeedback('');
                    }}
                    aria-expanded={isSelected}
                    className='flex w-full flex-wrap items-center gap-3 p-4 text-left sm:p-5'
                  >
                    <span className='h-3 w-3 shrink-0 rounded-full' style={{ backgroundColor: task.project.color ?? '#ea580c' }} />
                    <span className='min-w-0 flex-1'>
                      <span className='block truncate font-semibold text-white'>{task.title}</span>
                      <span className='mt-1 block text-xs text-zinc-400'>
                        {task.project.name} · Submitted by {task.reviewSubmittedBy?.name ?? task.assignedTo?.name ?? 'Unknown member'}
                      </span>
                    </span>
                    <span className='text-xs font-medium text-amber-400'>{timeWaiting(submittedAt)}</span>
                    <span className='w-full text-xs text-zinc-500 sm:w-auto sm:text-right'>
                      Assigned to {task.assignedTo?.name ?? 'Unassigned'}
                    </span>
                  </button>

                  {isSelected && (
                    <div className='space-y-5 border-t border-zinc-800 p-4 sm:p-5'>
                      <div>
                        <h2 className='text-sm font-semibold text-white'>Task details</h2>
                        <p className='mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-300'>{task.description || 'No description provided.'}</p>
                        <p className='mt-2 text-xs text-zinc-500'>
                          Priority: <span className='capitalize text-zinc-300'>{task.priority}</span>
                          {task.dueDate && <> · Due {new Date(task.dueDate).toLocaleDateString()}</>}
                          {' · '}Submitted {new Date(submittedAt).toLocaleString()}
                        </p>
                      </div>

                      {task.attachments.length > 0 && (
                        <section>
                          <h3 className='mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-zinc-400'>
                            <FileText size={14} /> Submitted files
                          </h3>
                          <div className='flex flex-wrap gap-2'>
                            {task.attachments.map((file) => (
                              <button
                                key={file.id}
                                type='button'
                                onClick={() => taskService.downloadAttachment(file.fileUrl, file.originalName).catch((error) => toast.error(errorMessage(error, 'Could not download file.')))}
                                className='inline-flex max-w-full items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs text-zinc-300 hover:border-orange-500/50'
                              >
                                <Download size={13} className='shrink-0' />
                                <span className='truncate'>{file.originalName}</span>
                              </button>
                            ))}
                          </div>
                        </section>
                      )}

                      {task.comments.length > 0 && (
                        <section>
                          <h3 className='mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-zinc-400'>
                            <MessageSquare size={14} /> Recent comments
                          </h3>
                          <div className='space-y-2'>
                            {[...task.comments].reverse().map((comment) => (
                              <div key={comment.id} className='rounded-xl bg-zinc-800 p-3'>
                                <p className='text-xs font-semibold text-zinc-300'>{comment.user.name} <span className='ml-1 font-normal text-zinc-500'>{new Date(comment.createdAt).toLocaleString()}</span></p>
                                <p className='mt-1 whitespace-pre-wrap text-sm text-zinc-400'>{comment.content}</p>
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                      {task.reviews.length > 0 && (
                        <section>
                          <h3 className='mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400'>Previous review feedback</h3>
                          <div className='space-y-2'>
                            {task.reviews.map((review) => (
                              <div key={review.id} className='rounded-xl border border-zinc-800 p-3'>
                                <p className='text-xs font-semibold text-zinc-300'>
                                  {review.reviewer.name} · {review.decision === 'approved' ? 'Approved' : 'Changes requested'} · {new Date(review.createdAt).toLocaleString()}
                                </p>
                                {review.feedback && <p className='mt-1 whitespace-pre-wrap text-sm text-zinc-400'>{review.feedback}</p>}
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                      {requestingChanges ? (
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            void submitDecision('changes_requested');
                          }}
                          className='space-y-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4'
                        >
                          <label htmlFor={`review-feedback-${task.id}`} className='block text-sm font-semibold text-white'>
                            What needs to change?
                          </label>
                          <textarea
                            id={`review-feedback-${task.id}`}
                            value={feedback}
                            onChange={(event) => setFeedback(event.target.value)}
                            maxLength={2000}
                            required
                            rows={3}
                            placeholder='Be specific so the member knows what to fix…'
                            className='w-full resize-y rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-orange-500'
                          />
                          <div className='flex flex-wrap justify-end gap-2'>
                            <button type='button' onClick={() => setRequestingChanges(false)} className='rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-zinc-800'>
                              Cancel
                            </button>
                            <button type='submit' disabled={!feedback.trim() || savingDecision} className='inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-50'>
                              {savingDecision ? <Loader2 size={14} className='animate-spin' /> : <RotateCcw size={14} />}
                              Send feedback
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className='flex flex-wrap justify-end gap-2 border-t border-zinc-800 pt-4'>
                          <button
                            type='button'
                            onClick={() => setRequestingChanges(true)}
                            className='inline-flex items-center gap-2 rounded-xl border border-amber-500/30 px-4 py-2.5 text-sm font-semibold text-amber-300 transition hover:bg-amber-500/10'
                          >
                            <X size={15} /> Request changes
                          </button>
                          <button
                            type='button'
                            onClick={() => void submitDecision('approved')}
                            disabled={savingDecision}
                            className='inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-500 disabled:opacity-50'
                          >
                            {savingDecision ? <Loader2 size={15} className='animate-spin' /> : <Check size={15} />}
                            Approve task
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
