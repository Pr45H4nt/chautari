import type { ForumType, Post } from '@/api/types';

/**
 * The three forum types are the app's main semantic axis, so each keeps one
 * colour everywhere it appears.
 */
export const forumTone: Record<ForumType, { label: string; text: string; dot: string }> = {
  notice: { label: 'Notice', text: 'text-amber', dot: 'bg-amber' },
  discussion: { label: 'Discussion', text: 'text-chalk-quiet', dot: 'bg-board-500' },
  poll: { label: 'Poll', text: 'text-amber-soft', dot: 'bg-amber-dim' },
};

/**
 * Everything in the "must read" column has to be able to leave it, or the
 * column becomes wallpaper and people stop reading it. Two exits:
 *
 * - acting on it: clearing a notice, voting in a poll;
 * - age: an uncleared notice from last semester is not something you still
 *   owe an answer to, so it drops off after a fortnight.
 *
 * Discussions never qualify. They are conversation, not obligation.
 */
export const ATTENTION_MAX_AGE_DAYS = 14;

export function needsAttention(post: Post): boolean {
  const type = post.forum_detail?.forum_type;
  if (!type || post.is_removed) return false;

  const ageDays = (Date.now() - new Date(post.created_at).getTime()) / 86_400_000;
  if (ageDays > ATTENTION_MAX_AGE_DAYS) return false;

  if (type === 'notice') return !post.is_read;
  if (type === 'poll') return post.my_poll_option === null;
  return false;
}

/**
 * The one reply worth printing on the front of a slip.
 *
 * A teacher answering the question *is* the answer, so it goes on the card
 * rather than making you open it. Anyone else's reply is just conversation and
 * stays inside.
 */
export function answerFor(post: Post): { who: string; body: string } | null {
  const reply = post.top_reply;
  const author = reply?.author_detail;
  if (!reply || !author) return null;
  if (author.role !== 'teacher' && author.role !== 'staff') return null;
  return { who: author.first_name || author.username, body: reply.body };
}
