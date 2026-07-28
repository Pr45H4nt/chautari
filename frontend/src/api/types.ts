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
  members_count: number;
  path: { id: number; name: string; slug: string; bubble_type: BubbleType }[];
  /**
   * Whether you may read this bubble's forums and posts. Wider than
   * membership: the bubbles above yours broadcast down to you, so they are
   * readable while `level` on them is still null. Do not re-derive it.
   */
  can_read: boolean;
  is_archived: boolean;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

/** A bubble the viewer belongs to, with their effective level on it. */
export interface MyBubble extends Bubble {
  level: PermissionLevel | null;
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

/** Just enough forum for a post card to say where it lives. */
export interface ForumBrief {
  id: number;
  title: string;
  forum_type: ForumType;
  allow_comments: boolean;
  is_locked: boolean;
  bubble: number;
  bubble_name: string;
}

export interface Forum {
  id: number;
  bubble: number;
  bubble_name: string;
  title: string;
  description: string;
  forum_type: ForumType;
  allow_comments: boolean;
  is_locked: boolean;
  created_by: number | null;
  posts_count: number;
  /** Server's verdict on whether you may post here. Do not re-derive it. */
  can_post: boolean;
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
  forum_detail: ForumBrief | null;
  title: string;
  body: string;
  author: number | null;
  author_detail: User | null;
  is_pinned: boolean;
  is_locked: boolean;
  score: number;
  comments_count: number;
  /** The viewer's own vote, so the arrows can render active. */
  my_vote: 1 | -1 | null;
  /** The poll option the viewer picked, or null if they haven't voted. */
  my_poll_option: number | null;
  poll_options: PollOption[];
  /** Taken down by a moderator. Only its author and moderators still see it. */
  is_removed: boolean;
  removed_reason: string;
  removed_by_detail: User | null;
  /**
   * Whether the viewer has acknowledged it. Discussions and polls are marked
   * on open; a notice waits for an explicit "Got it".
   */
  is_read: boolean;
  /** How many people have acknowledged it. Shown back on notices. */
  read_count: number;
  /** Server's verdict on whether the viewer may remove/restore here. */
  can_moderate: boolean;
  /** Other bubbles that accepted this post. */
  shared_into: { bubble: number; bubble_name: string }[];
  /**
   * A teacher's reply, if one exists, shown on the front of the card since
   * "sir replied" is usually the whole answer.
   */
  top_reply: { id: number; body: string; author_detail: User | null } | null;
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
  /** The author took it down. */
  is_deleted: boolean;
  /** A moderator took it down: reversible, and it says who and why. */
  is_removed: boolean;
  removed_reason: string;
  removed_by_detail: User | null;
  can_moderate: boolean;
  score: number;
  my_vote: 1 | -1 | null;
  created_at: string;
  updated_at: string;
}

export type ReportReason = 'spam' | 'off_topic' | 'abuse' | 'other';
export type ReportStatus = 'open' | 'actioned' | 'dismissed';

export interface Report {
  id: number;
  reporter: number;
  reporter_detail: User;
  post: number | null;
  post_title: string | null;
  comment: number | null;
  comment_body: string | null;
  bubble_name: string;
  reason: ReportReason;
  detail: string;
  status: ReportStatus;
  reviewed_by: number | null;
  reviewed_at: string | null;
  created_at: string;
}

export type ShareStatus = 'pending' | 'accepted' | 'rejected';

/** A post invited into another bubble, awaiting that bubble's moderators. */
export interface PostShare {
  id: number;
  post: number;
  post_title: string;
  post_author: User | null;
  origin_bubble_name: string;
  bubble: number;
  bubble_name: string;
  message: string;
  status: ShareStatus;
  requested_by: number | null;
  requested_by_detail: User | null;
  reviewed_by: number | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface RoomLastMessage {
  body: string;
  is_deleted: boolean;
  sender_name: string | null;
  sender: number | null;
  created_at: string;
}

export interface Room {
  id: number;
  name: string;
  description: string;
  bubble: number | null;
  bubble_name: string | null;
  is_private: boolean;
  created_by: number | null;
  members_count: number;
  is_member: boolean;
  last_message: RoomLastMessage | null;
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
