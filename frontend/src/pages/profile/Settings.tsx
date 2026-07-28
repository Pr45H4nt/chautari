import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { auth } from '@/api';
import { useAuth } from '@/stores/auth';
import { Confirm } from '@/components/Confirm';
import { Spinner } from '@/components/Spinner';
import { apiErrorMessage, roleLabel } from '@/lib/format';

function Note({ kind, children }: { kind: 'error' | 'ok'; children: React.ReactNode }) {
  return (
    <div
      className={
        kind === 'error'
          ? 'mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300'
          : 'mb-3 rounded-lg border border-amber/30 bg-amber/10 px-3 py-2 text-sm text-amber'
      }
    >
      {children}
    </div>
  );
}

export default function Settings() {
  const { user, refreshMe, logout } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
    bio: user?.bio ?? '',
    institution: user?.institution ?? '',
  });
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileOk, setProfileOk] = useState(false);

  const saveProfile = useMutation({
    mutationFn: () => auth.updateMe(profile),
    onSuccess: async () => {
      await refreshMe();
      setProfileError(null);
      setProfileOk(true);
      setTimeout(() => setProfileOk(false), 2000);
    },
    onError: (e) => setProfileError(apiErrorMessage(e)),
  });

  const [pw, setPw] = useState({ old_password: '', new_password: '', confirm: '' });
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwOk, setPwOk] = useState(false);
  const changePw = useMutation({
    mutationFn: () => auth.changePassword(pw.old_password, pw.new_password),
    onSuccess: () => {
      setPwError(null);
      setPwOk(true);
      setPw({ old_password: '', new_password: '', confirm: '' });
      setTimeout(() => setPwOk(false), 2000);
    },
    onError: (e) => setPwError(apiErrorMessage(e)),
  });

  const [signOutOpen, setSignOutOpen] = useState(false);
  const mismatch = !!pw.confirm && pw.new_password !== pw.confirm;

  return (
    <div className="page pb-16 pt-[26px]">
      <Link
        to="/me"
        className="block pb-3.5 text-[13px] text-chalk-faint transition-colors hover:text-chalk-dim"
      >
        ← your profile
      </Link>
      <h1 className="display text-[30px]">Settings</h1>

      <div className="eyebrow mt-8">You</div>
      {profileError && <Note kind="error">{profileError}</Note>}
      {profileOk && <Note kind="ok">Saved.</Note>}
      <div className="mt-3.5 flex flex-col gap-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="label">First name</label>
            <input
              className="input"
              value={profile.first_name}
              onChange={(e) => setProfile({ ...profile, first_name: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Last name</label>
            <input
              className="input"
              value={profile.last_name}
              onChange={(e) => setProfile({ ...profile, last_name: e.target.value })}
            />
          </div>
        </div>
        <div>
          <label className="label">Username</label>
          {/* Set by the campus, not by you: it's how a teacher finds you. */}
          <div className="rounded-lg border border-board-700 bg-board-900 px-4 py-3 text-[14.5px] text-chalk-faint">
            {user?.username} · set by your campus
          </div>
        </div>
        <div>
          <label className="label">Short bio</label>
          <textarea
            className="textarea"
            rows={3}
            placeholder="CSIT 5th sem. If a notice matters, I'll make sure you see it."
            value={profile.bio}
            onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
          />
        </div>
        <div>
          <label className="label">Campus</label>
          <input
            className="input"
            value={profile.institution}
            onChange={(e) => setProfile({ ...profile, institution: e.target.value })}
          />
        </div>
      </div>

      <div className="eyebrow mt-9">What reaches you</div>
      <div className="mt-3.5 flex flex-col gap-0.5">
        {/* Stated rather than switchable, because these are consequences of the
            permission model, not preferences. Saying so is more honest than a
            toggle that does nothing. */}
        <Rule
          title="Notices"
          detail="Stay on your board until you clear them. They can't be turned off; that is what makes a notice a notice."
        />
        <Rule
          title="Bubbles above yours"
          detail="A notice on your programme or the campus reaches you and everyone beneath it."
        />
        <Rule
          title="Bubbles beside yours"
          detail="Another section can't reach you unless one of your bubble's moderators accepts their post."
        />
        <Rule
          title="Your role"
          detail={`You are ${user ? roleLabel(user.role) : 'a student'}. What you may post depends on the bubble, not the role.`}
        />
      </div>

      <div className="eyebrow mt-9">Password</div>
      {pwError && <Note kind="error">{pwError}</Note>}
      {pwOk && <Note kind="ok">Password changed.</Note>}
      <div className="mt-3.5 flex flex-col gap-3.5">
        <div>
          <label className="label">Current password</label>
          <input
            type="password"
            className="input"
            value={pw.old_password}
            onChange={(e) => setPw({ ...pw, old_password: e.target.value })}
          />
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="label">New password</label>
            <input
              type="password"
              className="input"
              value={pw.new_password}
              onChange={(e) => setPw({ ...pw, new_password: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Confirm</label>
            <input
              type="password"
              className="input"
              value={pw.confirm}
              onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
            />
            {mismatch && (
              <div className="mt-1.5 text-xs text-rose-400">These don't match.</div>
            )}
          </div>
        </div>
        <button
          className="btn-ghost self-start"
          disabled={
            changePw.isPending || mismatch || !pw.old_password || !pw.new_password
          }
          onClick={() => changePw.mutate()}
        >
          {changePw.isPending ? <Spinner className="h-4 w-4" /> : 'Change password'}
        </button>
      </div>

      <div className="mt-9 flex gap-2.5">
        <button
          className="btn-primary"
          disabled={saveProfile.isPending}
          onClick={() => saveProfile.mutate()}
        >
          {saveProfile.isPending ? <Spinner className="h-4 w-4" /> : 'Save'}
        </button>
        <button className="btn-ghost" onClick={() => setSignOutOpen(true)}>
          Sign out
        </button>
      </div>

      <Confirm
        open={signOutOpen}
        title="Sign out?"
        body="You'll need your username and password to get back in."
        confirmLabel="Sign out"
        onConfirm={() => {
          logout();
          navigate('/login', { replace: true });
        }}
        onCancel={() => setSignOutOpen(false)}
      />
    </div>
  );
}

/** A fact about how the app treats you, stated plainly. */
function Rule({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="rounded-lg px-3.5 py-3.5 transition-colors hover:bg-board-800">
      <div className="text-[15px] text-chalk">{title}</div>
      <div className="mt-1 text-[12.5px] leading-relaxed text-chalk-faint">{detail}</div>
    </div>
  );
}
