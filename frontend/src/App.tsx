import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/stores/auth';
import RequireAuth from '@/routes/RequireAuth';
import AppShell from '@/components/AppShell';
import Login from '@/pages/auth/Login';
import Home from '@/pages/Home';
import BubblesIndex from '@/pages/bubbles/BubblesIndex';
import BubbleDetail from '@/pages/bubbles/BubbleDetail';
import ForumsIndex from '@/pages/forums/ForumsIndex';
import ForumDetail from '@/pages/forums/ForumDetail';
import PostDetail from '@/pages/forums/PostDetail';
import RoomsIndex from '@/pages/chat/RoomsIndex';
import RoomView from '@/pages/chat/RoomView';
import DMsIndex from '@/pages/chat/DMsIndex';
import DMView from '@/pages/chat/DMView';
import UserProfile from '@/pages/profile/UserProfile';
import Settings from '@/pages/profile/Settings';
import Moderation from '@/pages/moderation/Moderation';
import Drawer from '@/pages/Drawer';
import BubbleMembers from '@/pages/bubbles/BubbleMembers';

export default function App() {
  const bootstrap = useAuth((s) => s.bootstrap);
  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route index element={<Home />} />
            <Route path="bubbles" element={<BubblesIndex />} />
            <Route path="bubbles/:id" element={<BubbleDetail />} />
            <Route path="bubbles/:id/members" element={<BubbleMembers />} />
            <Route path="drawer" element={<Drawer />} />
            <Route path="forums" element={<ForumsIndex />} />
            <Route path="forums/:id" element={<ForumDetail />} />
            <Route path="posts/:id" element={<PostDetail />} />
            <Route path="rooms" element={<RoomsIndex />} />
            <Route path="rooms/:id" element={<RoomView />} />
            <Route path="dms" element={<DMsIndex />} />
            <Route path="dms/:id" element={<DMView />} />
            <Route path="moderation" element={<Moderation />} />
            <Route path="me" element={<UserProfile />} />
            <Route path="me/settings" element={<Settings />} />
            <Route path="users/:id" element={<UserProfile />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
