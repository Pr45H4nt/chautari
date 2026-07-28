import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { forums as forumsApi, posts as postsApi } from '@/api';
import { useAuth } from '@/stores/auth';
import { Spinner } from './Spinner';
import { apiErrorMessage, displayName, roleLabel } from '@/lib/format';
import type { Forum, ForumType } from '@/api/types';

/** What a freshly opened forum gets called if you don't name it. */
const defaultForumTitle: Record<ForumType, string> = {
  notice: 'Notices',
  discussion: 'Discussions',
  poll: 'Polls',
};

const kinds: { type: ForumType; name: string; blurb: string }[] = [
  {
    type: 'notice',
    name: 'A notice',
    blurb: 'Everyone must see it. Sits on their board until they clear it.',
  },
  {
    type: 'discussion',
    name: 'A discussion',
    blurb: 'A question or something to talk about. Anyone can reply.',
  },
  { type: 'poll', name: 'A poll', blurb: 'Fixed options, one vote each, counts shown.' },
];

/**
 * Putting something up on a board.
 *
 * You write it on the thing it will become - a notice is composed on amber
 * paper, a slip on cream - so what you are about to do to 43 people's boards
 * is visible before you do it, not after.
 */
export function Compose({
  bubbleId,
  bubbleName,
  reach,
  forums,
  initial,
  canOpenForum,
  onClose,
}: {
  bubbleId: number;
  bubbleName: string;
  /** How many people this bubble reaches, for the line under the sheet. */
  reach: number;
  forums: Forum[];
  initial: ForumType;
  /** Mod+ here, so posting into a missing kind can open the forum for them. */
  canOpenForum?: boolean;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [type, setType] = useState<ForumType>(initial);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [pinned, setPinned] = useState(false);
  const [forumId, setForumId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Every kind is offered. Whether you may actually put one up is the
  // server's call, and it says so when you try: a notice needs Mod here, a
  // discussion only needs to be able to read the bubble.
  const available = kinds;

  // Which forum this lands in. A bubble can have more than one forum of a
  // kind ("Notices", "Exam notices"), so it is picked, not guessed.
  const candidates = forums.filter((f) => f.forum_type === type && f.can_post);
  const target = candidates.find((f) => f.id === forumId) ?? candidates[0];

  const submit = useMutation({
    mutationFn: async () => {
      // A forum is plumbing, not something anyone should have to set up. If
      // this bubble has no forum of this kind yet, open one and post into it.
      const forum =
        target ??
        (await forumsApi.create({
          bubble: bubbleId,
          title: defaultForumTitle[type],
          forum_type: type,
          allow_comments: type !== 'notice',
        }));
      return postsApi.create({
        forum: forum.id,
        title,
        body,
        ...(type === 'poll'
          ? { poll_options_input: options.map((o) => o.trim()).filter(Boolean) }
          : {}),
      });
    },
    onSuccess: (post) => {
      qc.invalidateQueries({ queryKey: ['posts'] });
      qc.invalidateQueries({ queryKey: ['forums'] });
      onClose();
      navigate(`/posts/${post.id}`);
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  const onNotice = type === 'notice';
  const canSubmit =
    title.trim().length > 0 &&
    (target || canOpenForum) &&
    (type !== 'poll' || options.filter((o) => o.trim()).length >= 2);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-board-900/97 backdrop-blur-sm p-4 md:p-8">
      <div className="mx-auto w-full max-w-[700px]">
        <button
          onClick={onClose}
          className="pb-4 text-[13px] text-chalk-faint transition-colors hover:text-chalk-dim"
        >
          ← back to the {bubbleName} board
        </button>

        <div className="eyebrow">What are you putting up?</div>
        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
          {available.map((k) => {
            const on = k.type === type;
            return (
              <button
                key={k.type}
                onClick={() => {
                  setType(k.type);
                  setForumId(null);
                }}
                className={clsx(
                  'flex-1 rounded-[3px] px-[17px] py-[15px] text-left transition-colors',
                  on && k.type === 'notice'
                    ? 'bg-amber text-board-850'
                    : on
                      ? 'border border-board-500 bg-board-750'
                      : 'border border-board-600 bg-board-800 hover:border-board-500',
                )}
              >
                <div className={clsx('text-[15px]', on ? 'font-bold' : 'font-semibold text-chalk-muted')}>
                  {k.name}
                </div>
                <div
                  className={clsx(
                    'mt-1.5 text-[12.5px] leading-snug',
                    on && k.type === 'notice' ? 'opacity-75' : 'text-chalk-faint',
                  )}
                >
                  {k.blurb}
                </div>
              </button>
            );
          })}
        </div>

        <>
            <div className="mt-5 flex flex-wrap items-center gap-2.5 text-[13px]">
              <span className="text-chalk-faint">Goes into the forum</span>
              {candidates.length > 0 ? (
                <select
                  value={target?.id ?? ''}
                  onChange={(e) => setForumId(Number(e.target.value))}
                  className="rounded-lg border border-board-600 bg-board-800 px-3 py-1.5 text-[13px] text-chalk outline-none focus:border-amber"
                >
                  {candidates.map((f) => (
                    <option key={f.id} value={f.id} className="bg-board-800">
                      {f.title}
                    </option>
                  ))}
                </select>
              ) : canOpenForum ? (
                <span className="text-chalk-quiet">
                  none here yet, "{defaultForumTitle[type]}" will be opened
                </span>
              ) : (
                /* Only moderators open forums, so say so here rather than
                   letting the post fail on submit. */
                <span className="text-chalk-quiet">
                  there is no forum for that here yet. Ask a moderator to open one.
                </span>
              )}
            </div>

            <div
              className={clsx(
                'mt-3.5 px-8 pb-7 pt-8 md:px-[34px]',
                onNotice ? 'sheet-notice' : 'sheet-paper',
              )}
            >
              <div
                className={clsx(
                  'text-[11px] font-bold uppercase tracking-eyebrow',
                  onNotice ? 'opacity-60' : 'text-paper-quiet',
                )}
              >
                {type === 'discussion' ? 'Discussion' : type} · {bubbleName} · {reach}{' '}
                {reach === 1 ? 'person' : 'people'}
              </div>

              <input
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Say it in one line…"
                className={clsx(
                  'mt-3.5 w-full bg-transparent font-serif text-[30px] leading-tight outline-none',
                  onNotice
                    ? 'text-board-850 placeholder:text-board-850/40'
                    : 'text-paper-ink placeholder:text-paper-ink/35',
                )}
              />

              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={4}
                placeholder={
                  type === 'notice'
                    ? 'Then the detail. Where, when, what to bring.'
                    : 'Anything else worth saying.'
                }
                className={clsx(
                  'mt-4 w-full resize-y bg-transparent text-base leading-[1.75] outline-none',
                  onNotice
                    ? 'text-board-850/90 placeholder:text-board-850/40'
                    : 'text-paper-body placeholder:text-paper-ink/35',
                )}
              />

              {type === 'poll' && (
                <div className="mt-2 flex flex-col gap-2">
                  {options.map((o, i) => (
                    <input
                      key={i}
                      value={o}
                      onChange={(e) =>
                        setOptions(options.map((v, j) => (j === i ? e.target.value : v)))
                      }
                      placeholder={`Option ${i + 1}`}
                      className="w-full rounded-md border border-paper-edge bg-transparent px-3.5 py-2.5 text-sm text-paper-ink outline-none placeholder:text-paper-ink/35 focus:border-paper-rule"
                    />
                  ))}
                  <button
                    onClick={() => setOptions([...options, ''])}
                    className="self-start text-[13px] font-semibold text-paper-quiet hover:text-paper-ink"
                  >
                    + another option
                  </button>
                </div>
              )}

              <div
                className={clsx(
                  'mt-6 flex flex-wrap items-center gap-4 border-t pt-5',
                  onNotice ? 'border-board-850/20' : 'border-black/[.14]',
                )}
              >
                {onNotice && (
                  <button
                    onClick={() => setPinned((v) => !v)}
                    className="flex items-center gap-2 text-[13.5px] font-semibold"
                  >
                    <span
                      className={clsx(
                        'flex h-4 w-4 items-center justify-center rounded-[3px] text-[11px]',
                        pinned
                          ? 'bg-board-850 text-amber'
                          : 'border border-board-850/40 text-transparent',
                      )}
                    >
                      ✓
                    </span>
                    Pin to the top
                  </button>
                )}
                <div
                  className={clsx(
                    'ml-auto text-[13px]',
                    onNotice ? 'opacity-70' : 'text-paper-quiet',
                  )}
                >
                  posting as {user?.first_name || displayName(user)}
                  {user && user.role !== 'student' && `, ${roleLabel(user.role)}`}
                </div>
              </div>

              {error && (
                <div
                  className={clsx(
                    'mt-4 rounded-md px-3.5 py-2.5 text-[13px]',
                    onNotice ? 'bg-board-850/15' : 'bg-rose-900/10 text-rose-800',
                  )}
                >
                  {error}
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  disabled={!canSubmit || submit.isPending}
                  onClick={() => submit.mutate()}
                  className={clsx(
                    'rounded-md px-6 py-3 text-sm font-bold transition disabled:opacity-40',
                    onNotice
                      ? 'bg-board-850 text-amber hover:opacity-90'
                      : 'bg-paper-ink text-paper hover:opacity-90',
                  )}
                >
                  {submit.isPending ? (
                    <Spinner className="h-4 w-4" />
                  ) : (
                    'Put it on the board'
                  )}
                </button>
                <button
                  onClick={onClose}
                  className={clsx(
                    'rounded-md border px-5 py-3 text-sm font-semibold',
                    onNotice ? 'border-board-850/35' : 'border-paper-quiet/40 text-paper-body',
                  )}
                >
                  Discard
                </button>
              </div>
            </div>

            <div className="mt-4 text-[13px] leading-relaxed text-chalk-faint">
              {type === 'notice'
                ? `A notice reaches everyone in this bubble and every bubble beneath it: ${reach} ${reach === 1 ? 'person' : 'people'}. It stays on their board until they clear it.`
                : `This goes up on ${bubbleName}, where ${reach} ${reach === 1 ? 'person' : 'people'} can see it.`}
            </div>
        </>
      </div>
    </div>
  );
}
