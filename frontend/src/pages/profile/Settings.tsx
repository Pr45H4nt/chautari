import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { auth } from '@/api';
import { useAuth } from '@/stores/auth';
import { Spinner } from '@/components/Spinner';
import { apiErrorMessage } from '@/lib/format';

export default function Settings() {
  const { user, refreshMe } = useAuth();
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
      setPwOk(true);
      setPw({ old_password: '', new_password: '', confirm: '' });
      setTimeout(() => setPwOk(false), 2000);
    },
    onError: (e) => setPwError(apiErrorMessage(e)),
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Account settings</h1>

      <section className="card p-5">
        <h2 className="mb-4 font-semibold text-slate-800">Profile</h2>
        {profileError && <div className="mb-3 rounded bg-rose-50 p-2 text-sm text-rose-700">{profileError}</div>}
        {profileOk && <div className="mb-3 rounded bg-emerald-50 p-2 text-sm text-emerald-700">Saved.</div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">First name</label>
            <input className="input" value={profile.first_name} onChange={(e) => setProfile({ ...profile, first_name: e.target.value })} />
          </div>
          <div>
            <label className="label">Last name</label>
            <input className="input" value={profile.last_name} onChange={(e) => setProfile({ ...profile, last_name: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Institution</label>
            <input className="input" value={profile.institution} onChange={(e) => setProfile({ ...profile, institution: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Bio</label>
            <textarea className="input" rows={4} value={profile.bio} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} />
          </div>
        </div>
        <div className="mt-4">
          <button className="btn-primary" disabled={saveProfile.isPending} onClick={() => saveProfile.mutate()}>
            {saveProfile.isPending ? <Spinner className="h-4 w-4" /> : 'Save profile'}
          </button>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-4 font-semibold text-slate-800">Change password</h2>
        {pwError && <div className="mb-3 rounded bg-rose-50 p-2 text-sm text-rose-700">{pwError}</div>}
        {pwOk && <div className="mb-3 rounded bg-emerald-50 p-2 text-sm text-emerald-700">Password updated.</div>}
        <div className="space-y-3">
          <div>
            <label className="label">Current password</label>
            <input type="password" className="input" value={pw.old_password} onChange={(e) => setPw({ ...pw, old_password: e.target.value })} />
          </div>
          <div>
            <label className="label">New password</label>
            <input type="password" className="input" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} />
          </div>
          <div>
            <label className="label">Confirm new password</label>
            <input type="password" className="input" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          </div>
        </div>
        <div className="mt-4">
          <button
            className="btn-primary"
            disabled={changePw.isPending || !pw.new_password || pw.new_password !== pw.confirm}
            onClick={() => changePw.mutate()}
          >
            {changePw.isPending ? <Spinner className="h-4 w-4" /> : 'Update password'}
          </button>
        </div>
      </section>
    </div>
  );
}
