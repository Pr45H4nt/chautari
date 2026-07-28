import { api } from './client';
import type {
  Bubble,
  BubbleJoinRequest,
  BubbleMembership,
  BubbleTree,
  Comment,
  DirectMessage,
  DirectThread,
  Forum,
  ForumType,
  MyBubble,
  Paginated,
  PermissionLevel,
  Post,
  PostShare,
  Report,
  ReportReason,
  ReportStatus,
  Role,
  Room,
  RoomMessage,
  ShareStatus,
  User,
} from './types';

// --- auth + users ---
export const auth = {
  login: (username: string, password: string) =>
    api.post<{ access: string; refresh: string }>('/auth/login/', { username, password }).then((r) => r.data),
  register: (data: {
    username: string;
    email: string;
    password: string;
    password_confirm: string;
    first_name?: string;
    last_name?: string;
    role?: Role;
    institution?: string;
  }) => api.post<User>('/auth/register/', data).then((r) => r.data),
  me: () => api.get<User>('/auth/me/').then((r) => r.data),
  updateMe: (patch: Partial<User>) => api.patch<User>('/auth/me/', patch).then((r) => r.data),
  changePassword: (old_password: string, new_password: string) =>
    api.post('/users/change_password/', { old_password, new_password }).then((r) => r.data),
};

export const users = {
  list: (params?: { search?: string }) =>
    api.get<Paginated<User>>('/users/', { params }).then((r) => r.data),
  get: (id: number) => api.get<User>(`/users/${id}/`).then((r) => r.data),
  contributions: (id: number) =>
    api.get<{ posts: number; comments: number }>(`/users/${id}/contributions/`).then((r) => r.data),
};

// --- bubbles ---
export const bubbles = {
  list: (params?: {
    search?: string;
    bubble_type?: string;
    parent?: number | string;
    is_archived?: boolean;
  }) => api.get<Paginated<Bubble>>('/bubbles/', { params }).then((r) => r.data),
  roots: () => api.get<Bubble[]>('/bubbles/roots/').then((r) => r.data),
  mine: () => api.get<MyBubble[]>('/bubbles/my/').then((r) => r.data),
  get: (id: number) => api.get<Bubble>(`/bubbles/${id}/`).then((r) => r.data),
  tree: (id: number) => api.get<BubbleTree>(`/bubbles/${id}/tree/`).then((r) => r.data),
  myLevel: (id: number) =>
    api.get<{ level: PermissionLevel | null }>(`/bubbles/${id}/my_level/`).then((r) => r.data),
  create: (data: { name: string; slug: string; bubble_type: string; parent?: number | null; description?: string }) =>
    api.post<Bubble>('/bubbles/', data).then((r) => r.data),
  update: (id: number, patch: Partial<Bubble>) =>
    api.patch<Bubble>(`/bubbles/${id}/`, patch).then((r) => r.data),
  remove: (id: number) => api.delete(`/bubbles/${id}/`).then((r) => r.data),
  memberships: (id: number) =>
    api.get<BubbleMembership[]>(`/bubbles/${id}/memberships/`).then((r) => r.data),
  addMembership: (id: number, user: number, level: PermissionLevel) =>
    api.post<BubbleMembership>(`/bubbles/${id}/memberships/`, { user, level }).then((r) => r.data),
  joinRequests: {
    list: (params?: { bubble?: number; status?: string }) =>
      api.get<Paginated<BubbleJoinRequest>>('/join-requests/', { params }).then((r) => r.data),
    create: (bubble: number, message: string) =>
      api.post<BubbleJoinRequest>('/join-requests/', { bubble, message }).then((r) => r.data),
    approve: (id: number) =>
      api.post<BubbleJoinRequest>(`/join-requests/${id}/approve/`).then((r) => r.data),
    reject: (id: number) =>
      api.post<BubbleJoinRequest>(`/join-requests/${id}/reject/`).then((r) => r.data),
  },
};

// --- forums ---
export const forums = {
  list: (params?: { bubble?: number; forum_type?: ForumType; search?: string }) =>
    api.get<Paginated<Forum>>('/forums/', { params }).then((r) => r.data),
  get: (id: number) => api.get<Forum>(`/forums/${id}/`).then((r) => r.data),
  create: (data: {
    bubble: number;
    title: string;
    description?: string;
    forum_type: ForumType;
    allow_comments?: boolean;
  }) => api.post<Forum>('/forums/', data).then((r) => r.data),
  update: (id: number, patch: Partial<Forum>) =>
    api.patch<Forum>(`/forums/${id}/`, patch).then((r) => r.data),
  remove: (id: number) => api.delete(`/forums/${id}/`).then((r) => r.data),
};

export const posts = {
  list: (params?: {
    forum?: number;
    forum__bubble?: number;
    forum__forum_type?: ForumType;
    author?: number;
    search?: string;
  }) => api.get<Paginated<Post>>('/posts/', { params }).then((r) => r.data),
  get: (id: number) => api.get<Post>(`/posts/${id}/`).then((r) => r.data),
  create: (data: {
    forum: number;
    title: string;
    body?: string;
    poll_options_input?: string[];
  }) => api.post<Post>('/posts/', data).then((r) => r.data),
  update: (id: number, patch: Partial<Post>) =>
    api.patch<Post>(`/posts/${id}/`, patch).then((r) => r.data),
  remove: (id: number) => api.delete(`/posts/${id}/`).then((r) => r.data),
  vote: (id: number, value: 1 | -1) =>
    api.post(`/posts/${id}/vote/`, { value }).then((r) => r.data),
  clearVote: (id: number) => api.delete(`/posts/${id}/vote/clear/`).then((r) => r.data),
  pollVote: (id: number, option: number) =>
    api.post(`/posts/${id}/poll/vote/`, { option }).then((r) => r.data),
  comments: (id: number) =>
    api.get<Comment[]>(`/posts/${id}/comments/`).then((r) => r.data),
  /** Moderator takedown. `remove` is reversible; `remove()` above is not. */
  moderatorRemove: (id: number, reason: string) =>
    api.post<Post>(`/posts/${id}/remove/`, { reason }).then((r) => r.data),
  restore: (id: number) => api.post<Post>(`/posts/${id}/restore/`).then((r) => r.data),
  markRead: (id: number) => api.post(`/posts/${id}/read/`).then((r) => r.data),
  share: (id: number, bubble: number, message?: string) =>
    api.post<PostShare>(`/posts/${id}/share/`, { bubble, message }).then((r) => r.data),
};

export const comments = {
  create: (data: { post: number; parent?: number | null; body: string }) =>
    api.post<Comment>('/comments/', data).then((r) => r.data),
  update: (id: number, patch: Partial<Comment>) =>
    api.patch<Comment>(`/comments/${id}/`, patch).then((r) => r.data),
  remove: (id: number) => api.delete(`/comments/${id}/`).then((r) => r.data),
  vote: (id: number, value: 1 | -1) =>
    api.post(`/comments/${id}/vote/`, { value }).then((r) => r.data),
  moderatorRemove: (id: number, reason: string) =>
    api.post<Comment>(`/comments/${id}/remove/`, { reason }).then((r) => r.data),
  restore: (id: number) => api.post<Comment>(`/comments/${id}/restore/`).then((r) => r.data),
};

// --- moderation ---
export const reports = {
  /** Scoped server-side to the bubbles you moderate: a member gets an empty list. */
  list: (params?: { status?: ReportStatus; reason?: ReportReason }) =>
    api.get<Paginated<Report>>('/reports/', { params }).then((r) => r.data),
  create: (data: {
    post?: number;
    comment?: number;
    reason: ReportReason;
    detail?: string;
  }) => api.post<Report>('/reports/', data).then((r) => r.data),
  resolve: (id: number, status: ReportStatus) =>
    api.patch<Report>(`/reports/${id}/`, { status }).then((r) => r.data),
};

export const postShares = {
  /** Shares awaiting bubbles you moderate, plus ones you requested yourself. */
  list: (params?: { status?: ShareStatus; bubble?: number; post?: number }) =>
    api.get<Paginated<PostShare>>('/post-shares/', { params }).then((r) => r.data),
  accept: (id: number) => api.post<PostShare>(`/post-shares/${id}/accept/`).then((r) => r.data),
  reject: (id: number) => api.post<PostShare>(`/post-shares/${id}/reject/`).then((r) => r.data),
};

// --- chat ---
export const chat = {
  rooms: {
    list: (params?: { bubble?: number; search?: string }) =>
      api.get<Paginated<Room>>('/rooms/', { params }).then((r) => r.data),
    get: (id: number) => api.get<Room>(`/rooms/${id}/`).then((r) => r.data),
    create: (data: { name: string; description?: string; bubble?: number | null; is_private?: boolean }) =>
      api.post<Room>('/rooms/', data).then((r) => r.data),
    join: (id: number) => api.post(`/rooms/${id}/join/`).then((r) => r.data),
    leave: (id: number) => api.post(`/rooms/${id}/leave/`).then((r) => r.data),
    messages: (id: number) =>
      api.get<RoomMessage[]>(`/rooms/${id}/messages/`).then((r) => r.data),
    send: (id: number, body: string) =>
      api.post<RoomMessage>(`/rooms/${id}/messages/`, { body }).then((r) => r.data),
  },
  dms: {
    list: () => api.get<Paginated<DirectThread>>('/dms/').then((r) => r.data),
    open: (peer: number) => api.post<DirectThread>('/dms/', { peer }).then((r) => r.data),
    messages: (id: number) =>
      api.get<DirectMessage[]>(`/dms/${id}/messages/`).then((r) => r.data),
    send: (id: number, body: string) =>
      api.post<DirectMessage>(`/dms/${id}/messages/`, { body }).then((r) => r.data),
    markRead: (id: number) => api.post(`/dms/${id}/read/`).then((r) => r.data),
  },
};
