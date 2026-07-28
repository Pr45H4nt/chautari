import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { bubbles as bubblesApi, comments as commentsApi, posts as postsApi, reports } from '@/api';
import { Modal } from './Modal';
import { Spinner } from './Spinner';
import { apiErrorMessage, displayName } from '@/lib/format';
import type { Post, ReportReason, User } from '@/api/types';

const reasons: { value: ReportReason; label: string }[] = [
  { value: 'off_topic', label: 'Off topic for this bubble' },
  { value: 'spam', label: 'Spam or advertising' },
  { value: 'abuse', label: 'Abusive or harassing' },
  { value: 'other', label: 'Something else' },
];

/**
 * What a reader sees in place of removed content.
 *
 * Removal names the moderator and the reason on purpose: that is the whole
 * difference between it and a deletion, and it is what makes the power safe
 * to hand to a class representative.
 */
export function RemovedBanner({
  reason,
  by,
  className,
}: {
  reason: string;
  by: User | null;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[3px] border border-amber/30 bg-amber/[0.07] px-4 py-3 text-[12.5px] text-chalk-quiet ${className ?? ''}`}
    >
      <b className="text-amber">Taken down by a moderator</b>
      {by && <> · {displayName(by)}</>}
      {reason && <div className="mt-1 italic">“{reason}”</div>}
      <div className="mt-1.5 text-[11.5px] text-chalk-faint">
        Only you and this bubble's moderators can still see it. They can put it back.
      </div>
    </div>
  );
}

/** Remove / restore, shown only where the server says you may act. */
export function ModeratorActions({ post }: { post: Post }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['post', post.id] });
    qc.invalidateQueries({ queryKey: ['posts'] });
    qc.invalidateQueries({ queryKey: ['reports'] });
  };

  const remove = useMutation({
    mutationFn: () => postsApi.moderatorRemove(post.id, reason),
    onSuccess: () => {
      refresh();
      setOpen(false);
      setReason('');
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });
  const restore = useMutation({
    mutationFn: () => postsApi.restore(post.id),
    onSuccess: refresh,
  });

  if (!post.can_moderate) return null;

  if (post.is_removed) {
    return (
      <button
        className="btn-ghost btn-sm"
        disabled={restore.isPending}
        onClick={() => restore.mutate()}
      >
        Put it back
      </button>
    );
  }

  return (
    <>
      <button className="btn-ghost btn-sm" onClick={() => setOpen(true)}>
        Take down
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Take this down"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={remove.isPending} onClick={() => remove.mutate()}>
              {remove.isPending ? <Spinner className="h-4 w-4" /> : 'Remove'}
            </button>
          </>
        }
      >
        {error && (
          <div className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-300">
            {error}
          </div>
        )}
        <p className="mb-3 text-[12.5px] leading-relaxed text-chalk-quiet">
          The post stays in the database and you can restore it. Its author will still see it,
          along with your name and the reason you give here.
        </p>
        <label className="label">Reason</label>
        <input
          className="input"
          autoFocus
          placeholder="e.g. Not related to this class"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Modal>
    </>
  );
}

/** Flag a post or comment for the bubble's moderators. */
export function ReportButton({
  post,
  comment,
  label = 'Report',
  onPaper,
}: {
  post?: number;
  comment?: number;
  label?: string;
  /** Rendered inside a paper slip, where amber-on-cream disappears. */
  onPaper?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>('off_topic');
  const [detail, setDetail] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: () => reports.create({ post, comment, reason, detail }),
    onSuccess: () => {
      setOpen(false);
      setDetail('');
      setError(null);
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  return (
    <>
      <button
        className={
          onPaper
            ? 'transition-colors hover:text-paper-ink'
            : 'transition-colors hover:text-amber'
        }
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Report to moderators"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={submit.isPending} onClick={() => submit.mutate()}>
              {submit.isPending ? <Spinner className="h-4 w-4" /> : 'Send report'}
            </button>
          </>
        }
      >
        {error && (
          <div className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-300">
            {error}
          </div>
        )}
        <p className="mb-3 text-[12.5px] leading-relaxed text-chalk-quiet">
          This goes to the moderators of the bubble it was posted in. Nothing is removed
          automatically.
        </p>
        <label className="label">Why</label>
        <select
          className="input"
          value={reason}
          onChange={(e) => setReason(e.target.value as ReportReason)}
        >
          {reasons.map((r) => (
            <option key={r.value} value={r.value} className="bg-board-800">
              {r.label}
            </option>
          ))}
        </select>
        <label className="label mt-3">Anything to add?</label>
        <textarea
          className="textarea"
          rows={3}
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
        />
      </Modal>
    </>
  );
}

/**
 * Invite a post into another bubble.
 *
 * The tree reaches up and down but never sideways, so this is the only way to
 * put something in front of a sibling section without posting above both and
 * spamming everyone else underneath. The target bubble's own moderators decide.
 */
export function ShareButton({ post }: { post: Post }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<{ id: number; name: string } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const searching = search.trim().length > 1;
  const { data: results, isFetching } = useQuery({
    queryKey: ['bubbles', 'share-search', search],
    queryFn: () => bubblesApi.list({ search: search.trim() }),
    enabled: open && searching,
  });

  const submit = useMutation({
    mutationFn: () => postsApi.share(post.id, picked!.id, message),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['post-shares'] });
      setSent(true);
      setError(null);
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  const close = () => {
    setOpen(false);
    setPicked(null);
    setSearch('');
    setMessage('');
    setSent(false);
    setError(null);
  };

  return (
    <>
      <button className="btn-ghost btn-sm" onClick={() => setOpen(true)}>
        Invite another bubble
      </button>
      <Modal
        open={open}
        onClose={close}
        title="Invite another bubble"
        footer={
          sent ? (
            <button className="btn-primary" onClick={close}>
              Done
            </button>
          ) : (
            <>
              <button className="btn-ghost" onClick={close}>
                Cancel
              </button>
              <button
                className="btn-primary"
                disabled={!picked || submit.isPending}
                onClick={() => submit.mutate()}
              >
                {submit.isPending ? <Spinner className="h-4 w-4" /> : 'Send request'}
              </button>
            </>
          )
        }
      >
        {sent ? (
          <div className="text-[13px] leading-relaxed text-chalk-quiet">
            Sent to <b className="text-chalk">{picked?.name}</b>. One of its moderators has to
            accept before anyone there can see the post. You can track it from the moderation queue.
          </div>
        ) : (
          <>
            {error && (
              <div className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-300">
                {error}
              </div>
            )}
            <p className="mb-3 text-[12.5px] leading-relaxed text-chalk-quiet">
              The post stays where it is and keeps one comment thread. A moderator of the bubble
              you pick decides whether to carry it, so nothing lands in their space uninvited.
            </p>
            <label className="label">Which bubble</label>
            {picked ? (
              <div className="flex items-center gap-2 rounded-lg border border-board-500 bg-board-800 px-3 py-2 text-[13px]">
                <span className="truncate">{picked.name}</span>
                <button
                  className="ml-auto flex-none text-[11.5px] text-amber"
                  onClick={() => setPicked(null)}
                >
                  change
                </button>
              </div>
            ) : (
              <>
                <input
                  className="input"
                  autoFocus
                  placeholder="Search for a section, subject or programme…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {isFetching && <Spinner className="mx-auto my-3 h-4 w-4" />}
                {searching && results && (
                  <div className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-board-600">
                    {results.results.length === 0 ? (
                      <div className="px-3 py-2.5 text-[12.5px] text-chalk-faint">
                        No bubble matches “{search.trim()}”.
                      </div>
                    ) : (
                      results.results.map((b) => (
                        <button
                          key={b.id}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] transition-colors hover:bg-board-750"
                          onClick={() => setPicked({ id: b.id, name: b.name })}
                        >
                          <span className="truncate">{b.name}</span>
                          <span className="ml-auto flex-none text-[10.5px] uppercase tracking-wide text-chalk-faint">
                            {b.bubble_type}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </>
            )}
            <label className="label mt-3">Note for their moderators</label>
            <textarea
              className="textarea"
              rows={2}
              placeholder="e.g. Farewell is for both sections, come plan with us."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </>
        )}
      </Modal>
    </>
  );
}

/** Take down / put back a single reply, inline in the thread. */
export function CommentModeratorActions({
  commentId,
  isRemoved,
  postId,
  onPaper,
}: {
  commentId: number;
  isRemoved: boolean;
  postId: number;
  onPaper?: boolean;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['post-comments', postId] });

  const remove = useMutation({
    mutationFn: () => commentsApi.moderatorRemove(commentId, reason),
    onSuccess: () => {
      refresh();
      setOpen(false);
      setReason('');
    },
  });
  const restore = useMutation({
    mutationFn: () => commentsApi.restore(commentId),
    onSuccess: refresh,
  });

  const hover = onPaper ? 'hover:text-paper-ink' : 'hover:text-amber';

  if (isRemoved) {
    return (
      <button className={`transition-colors ${hover}`} onClick={() => restore.mutate()}>
        Put it back
      </button>
    );
  }

  return (
    <>
      <button className={`transition-colors ${hover}`} onClick={() => setOpen(true)}>
        Take down
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Take this reply down?"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              className="btn-danger"
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              {remove.isPending ? <Spinner className="h-4 w-4" /> : 'Take it down'}
            </button>
          </>
        }
      >
        <p className="mb-3 text-[12.5px] leading-relaxed text-chalk-quiet">
          The reply stays in the database and you can put it back. Its author will still see it,
          along with your name and the reason you give here.
        </p>
        <label className="label">Reason</label>
        <input
          className="input"
          autoFocus
          placeholder="e.g. Be civil"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Modal>
    </>
  );
}
