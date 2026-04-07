export type Role = 'staff' | 'teacher' | 'cr' | 'student';

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: Role;
  bio: string;
  avatar: string | null;
  institution: string;
  date_joined: string;
  created_at: string;
  updated_at: string;
}

export type BubbleType = 'campus' | 'program' | 'semester' | 'section' | 'subject' | 'other';
export type PermissionLevel = 'root' | 'owner' | 'mod' | 'member';

export interface Bubble {
  id: number;
  name: string;
  slug: string;
  description: string;
  bubble_type: BubbleType;
  parent: number | null;
  children_count: number;
  path: { id: number; name: string; slug: string; bubble_type: BubbleType }[];
  is_archived: boolean;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

export interface BubbleTree {
  id: number;
  name: string;
  slug: string;
  bubble_type: BubbleType;
  children: BubbleTree[];
}

export interface BubbleMembership {
  id: number;
  bubble: number;
  user: number;
  user_detail: User;
  level: PermissionLevel;
  granted_by: number | null;
  created_at: string;
}

export interface BubbleJoinRequest {
  id: number;
  bubble: number;
  user: number;
  user_detail: User;
  message: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by: number | null;
  created_at: string;
  reviewed_at: string | null;
}

export type ForumType = 'notice' | 'discussion' | 'poll';

export interface Forum {
  id: number;
  bubble: number;
  title: string;
  description: string;
  forum_type: ForumType;
  allow_comments: boolean;
  is_locked: boolean;
  created_by: number | null;
  posts_count: number;
  created_at: string;
  updated_at: string;
}

export interface PollOption {
  id: number;
  text: string;
  order: number;
  votes_count: number;
}

export interface Post {
  id: number;
  forum: number;
  title: string;
  body: string;
  author: number | null;
  author_detail: User | null;
  is_pinned: boolean;
  is_locked: boolean;
  score: number;
  comments_count: number;
  poll_options: PollOption[];
  created_at: string;
  updated_at: string;
}

export interface Comment {
  id: number;
  post: number;
  parent: number | null;
  author: number | null;
  author_detail: User | null;
  body: string;
  is_deleted: boolean;
  score: number;
  created_at: string;
  updated_at: string;
}

export interface Room {
  id: number;
  name: string;
  description: string;
  bubble: number | null;
  is_private: boolean;
  created_by: number | null;
  members_count: number;
  is_member: boolean;
  created_at: string;
}

export interface RoomMessage {
  id: number;
  room: number;
  sender: number | null;
  sender_detail: User | null;
  body: string;
  is_deleted: boolean;
  created_at: string;
  edited_at: string | null;
}

export interface DirectThread {
  id: number;
  user_a: number;
  user_b: number;
  user_a_detail: User;
  user_b_detail: User;
  last_message: DirectMessage | null;
  created_at: string;
}

export interface DirectMessage {
  id: number;
  thread: number;
  sender: number | null;
  sender_detail: User | null;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
