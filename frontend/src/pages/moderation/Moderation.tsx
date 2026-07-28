import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { postShares, reports } from '@/api';
import { Spinner } from '@/components/Spinner';
import { EmptyState } from '@/components/EmptyState';
import { displayName, shortTime } from '@/lib/format';
import type { ReportReason } from '@/api/types';

const reasonLabel: Record<ReportReason, string> = {
  spam: 'Spam',
  off_topic: 'Off topic',
  abuse: 'Abusive',
  other: 'Other',
};

/**
 * One queue for both things a moderator is asked to decide: content someone
 * flagged, and posts a neighbouring bubble wants to bring in. Both lists are
 * scoped server-side to the bubbles you actually moderate.
 */
export default function Moderation() {
  const qc = useQueryClient();

  const { data: openReports, isLoading: reportsLoading } = useQuery({
    queryKey: ['reports', 'open'],
    queryFn: () => reports.list({ status: 'open' }),
  });
  const { data: shares, isLoading: sharesLoading } = useQuery({
    queryKey: ['post-shares', 'pending'],
    queryFn: () => postShares.list({ status: 'pending' }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['reports'] });
    qc.invalidateQueries({ queryKey: ['post-shares'] });
    qc.invalidateQueries({ queryKey: ['posts'] });
  };

  const resolve = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'actioned' | 'dismissed' }) =>
      reports.resolve(id, status),
    onSuccess: invalidate,
  });
  const decideShare = useMutation({
    mutationFn: ({ id, accept }: { id: number; accept: boolean }) =>
      accept ? postShares.accept(id) : postShares.reject(id),
    onSuccess: invalidate,
  });

  const reportRows = openReports?.results ?? [];
  const shareRows = shares?.results ?? [];
  const loading = reportsLoading || sharesLoading;

  return (
    <div>
      <header className="page pb-5 pt-[26px]">
        <h1 className="display text-[30px]">Moderation</h1>
        <div className="mt-1.5 text-[12.5px] text-chalk-quiet">
          Only the bubbles you moderate. Removals are reversible and recorded against your name.
        </div>
      </header>

      <div className="page pb-10 pt-6">
        {loading && <Spinner className="mx-auto my-10 h-6 w-6" />}

        {!loading && reportRows.length === 0 && shareRows.length === 0 && (
          <EmptyState
            title="Nothing waiting"
            description="Reported posts and requests to share a post into your bubble will appear here."
          />
        )}

        {shareRows.length > 0 && (
          <>
            <div className="eyebrow-amber">Requests to share · {shareRows.length}</div>
            <div className="mt-3 flex flex-col gap-2.5">
              {shareRows.map((s) => (
                <div key={s.id} className="card px-4 py-3.5">
                  <div className="text-[11.5px] text-chalk-faint">
                    {s.origin_bubble_name} → <b className="text-chalk">{s.bubble_name}</b> ·{' '}
                    {shortTime(s.created_at)}
                  </div>
                  <Link
                    to={`/posts/${s.post}`}
                    className="mt-1.5 block text-[14px] font-semibold hover:text-amber"
                  >
                    {s.post_title}
                  </Link>
                  <div className="mt-1 text-[11.5px] text-chalk-quiet">
                    asked by{' '}
                    {s.requested_by_detail ? displayName(s.requested_by_detail) : 'someone'}
                    {s.post_author && <> · written by {displayName(s.post_author)}</>}
                  </div>
                  {s.message && (
                    <div className="mt-2 border-l-2 border-board-600 pl-3 text-[12.5px] text-chalk-quiet">
                      “{s.message}”
                    </div>
                  )}
                  <div className="mt-3 flex gap-2">
                    <button
                      className="btn-primary btn-sm"
                      disabled={decideShare.isPending}
                      onClick={() => decideShare.mutate({ id: s.id, accept: true })}
                    >
                      Accept into {s.bubble_name}
                    </button>
                    <button
                      className="btn-ghost btn-sm"
                      disabled={decideShare.isPending}
                      onClick={() => decideShare.mutate({ id: s.id, accept: false })}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {reportRows.length > 0 && (
          <>
            <div className={shareRows.length > 0 ? 'eyebrow mt-8' : 'eyebrow'}>
              Reported · {reportRows.length}
            </div>
            <div className="mt-3 flex flex-col gap-2.5">
              {reportRows.map((r) => (
                <div key={r.id} className="card px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-chalk-faint">
                    <span className="font-bold uppercase tracking-tag text-amber-soft">
                      {reasonLabel[r.reason]}
                    </span>
                    <span>{r.bubble_name}</span>
                    <span>· reported by {displayName(r.reporter_detail)}</span>
                    <span className="ml-auto">{shortTime(r.created_at)}</span>
                  </div>
                  <Link
                    to={`/posts/${r.post ?? ''}`}
                    className="mt-1.5 block text-[14px] font-semibold hover:text-amber"
                  >
                    {r.post_title ?? `Comment: “${(r.comment_body ?? '').slice(0, 90)}”`}
                  </Link>
                  {r.detail && (
                    <div className="mt-1.5 text-[12.5px] text-chalk-quiet">“{r.detail}”</div>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.post && (
                      <Link to={`/posts/${r.post}`} className="btn-ghost btn-sm">
                        Open and decide
                      </Link>
                    )}
                    <button
                      className="btn-ghost btn-sm"
                      disabled={resolve.isPending}
                      onClick={() => resolve.mutate({ id: r.id, status: 'actioned' })}
                    >
                      Mark actioned
                    </button>
                    <button
                      className="btn-ghost btn-sm"
                      disabled={resolve.isPending}
                      onClick={() => resolve.mutate({ id: r.id, status: 'dismissed' })}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
