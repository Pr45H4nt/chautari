"""Tests for forum reads, write scope, moderation, read state and sharing.

These run against the API rather than the model layer, because every rule
worth testing here is a rule about what a *request* is allowed to do. The
campus tree comes from apps.bubbles.tests.
"""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.bubbles.tests import TreeFixtureMixin

from .models import Comment, Forum, ForumType, Post, PostShare, Report

POSTS = '/api/v1/posts/'
COMMENTS = '/api/v1/comments/'
REPORTS = '/api/v1/reports/'
SHARES = '/api/v1/post-shares/'


class ForumFixtureMixin(TreeFixtureMixin):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()

        def forum(bubble, title, forum_type):
            return Forum.objects.create(bubble=bubble, title=title, forum_type=forum_type)

        cls.campus_square = forum(cls.campus, 'Campus Square', ForumType.DISCUSSION)
        cls.campus_notices = forum(cls.campus, 'Campus Notices', ForumType.NOTICE)
        cls.sem5_talk = forum(cls.sem5, 'Semester 5 Common Room', ForumType.DISCUSSION)
        cls.sec_a_talk = forum(cls.sec_a, 'Section A Chat', ForumType.DISCUSSION)
        cls.sec_b_talk = forum(cls.sec_b, 'Section B Chat', ForumType.DISCUSSION)

        cls.alice_post = Post.objects.create(
            forum=cls.sec_a_talk, title='Farewell planning', body='Ideas?', author=cls.alice,
        )
        cls.bob_post = Post.objects.create(
            forum=cls.sec_b_talk, title='Section B only', body='hi', author=cls.bob,
        )
        cls.campus_post = Post.objects.create(
            forum=cls.campus_square, title='Hackathon', body='All welcome', author=cls.teacher,
        )
        cls.sem5_post = Post.objects.create(
            forum=cls.sem5_talk, title='Semester notice board', body='...', author=cls.teacher,
        )

    def as_user(self, user):
        self.client.force_authenticate(user=user)
        return self.client

    def post_ids(self, response):
        return {row['id'] for row in response.json()['results']}


class PostVisibilityTests(ForumFixtureMixin, APITestCase):
    def test_member_sees_posts_in_own_section(self):
        res = self.as_user(self.alice).get(POSTS)
        self.assertIn(self.alice_post.id, self.post_ids(res))

    def test_member_sees_posts_from_ancestors(self):
        """A campus post is a broadcast addressed to everyone underneath it."""
        res = self.as_user(self.alice).get(POSTS)
        ids = self.post_ids(res)
        self.assertIn(self.campus_post.id, ids)
        self.assertIn(self.sem5_post.id, ids)

    def test_sibling_section_is_absent_from_the_list(self):
        res = self.as_user(self.alice).get(POSTS)
        self.assertNotIn(self.bob_post.id, self.post_ids(res))

    def test_sibling_section_detail_is_404_not_403(self):
        """404, so the response does not confirm the post exists."""
        res = self.as_user(self.alice).get(f'{POSTS}{self.bob_post.id}/')
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_staff_sees_every_bubble(self):
        res = self.as_user(self.staff).get(POSTS)
        self.assertIn(self.bob_post.id, self.post_ids(res))


class PostWriteScopeTests(ForumFixtureMixin, APITestCase):
    def test_member_may_post_in_an_ancestor_discussion(self):
        """Reach without authority: a student can address the whole campus."""
        res = self.as_user(self.alice).post(
            POSTS, {'forum': self.campus_square.id, 'title': 'Lost ID card', 'body': 'blue lanyard'},
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

    def test_member_may_not_post_a_campus_notice(self):
        """Authority is bounded by forum type however far up the tree you are."""
        res = self.as_user(self.alice).post(
            POSTS, {'forum': self.campus_notices.id, 'title': 'Fake exam date', 'body': '!'},
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_member_may_not_post_into_a_sibling_section(self):
        res = self.as_user(self.alice).post(
            POSTS, {'forum': self.sec_b_talk.id, 'title': 'hello', 'body': 'hi'},
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_moderator_may_post_a_notice_in_own_bubble(self):
        notice = Forum.objects.create(
            bubble=self.sec_a, title='Section A Notices', forum_type=ForumType.NOTICE,
        )
        res = self.as_user(self.cr_a).post(
            POSTS, {'forum': notice.id, 'title': 'Lab shifted', 'body': 'to 2pm'},
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

    def test_member_may_not_open_a_forum_anywhere(self):
        """Which forums a bubble has is a moderator's call, not a member's.

        Not just on the campus above them: a student cannot open one in their
        own section either. Clutter is bounded by which forums exist.
        """
        for bubble in (self.campus, self.sem5, self.sec_a):
            res = self.as_user(self.alice).post(
                '/api/v1/forums/',
                {'bubble': bubble.id, 'title': 'Memes', 'forum_type': 'discussion'},
            )
            self.assertEqual(
                res.status_code, status.HTTP_403_FORBIDDEN,
                f'a member should not be able to open a forum on {bubble.name}',
            )

    def test_moderator_may_open_a_forum_on_their_own_bubble(self):
        res = self.as_user(self.cr_a).post(
            '/api/v1/forums/',
            {'bubble': self.sec_a.id, 'title': 'Exam notices', 'forum_type': 'notice'},
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

    def test_moderator_may_not_open_a_forum_above_their_bubble(self):
        """Moderation runs downward only, and opening a forum is moderation."""
        res = self.as_user(self.cr_a).post(
            '/api/v1/forums/',
            {'bubble': self.sem5.id, 'title': 'Semester chat', 'forum_type': 'discussion'},
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)


class PostModerationTests(ForumFixtureMixin, APITestCase):
    def remove_url(self, post):
        return f'{POSTS}{post.id}/remove/'

    def test_moderator_removal_records_who_and_why(self):
        res = self.as_user(self.cr_a).post(
            self.remove_url(self.alice_post), {'reason': 'Off topic for this class'},
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.alice_post.refresh_from_db()
        self.assertTrue(self.alice_post.is_removed)
        self.assertEqual(self.alice_post.removed_by, self.cr_a)
        self.assertEqual(self.alice_post.removed_reason, 'Off topic for this class')
        self.assertIsNotNone(self.alice_post.removed_at)

    def test_removed_post_disappears_for_other_members(self):
        self.as_user(self.cr_a).post(self.remove_url(self.alice_post), {'reason': 'spam'})
        res = self.as_user(self.dave).get(POSTS)
        self.assertNotIn(self.alice_post.id, self.post_ids(res))

    def test_removed_post_stays_visible_to_its_author(self):
        """Otherwise a student watches their post vanish with no explanation."""
        self.as_user(self.cr_a).post(self.remove_url(self.alice_post), {'reason': 'spam'})
        res = self.as_user(self.alice).get(f'{POSTS}{self.alice_post.id}/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.json()['is_removed'])
        self.assertEqual(res.json()['removed_reason'], 'spam')

    def test_removed_post_stays_visible_to_moderators(self):
        self.as_user(self.cr_a).post(self.remove_url(self.alice_post), {'reason': 'spam'})
        res = self.as_user(self.cr_a).get(POSTS)
        self.assertIn(self.alice_post.id, self.post_ids(res))

    def test_moderator_cannot_hard_delete_a_post(self):
        """The power a CR gets is reversible; deletion is not."""
        res = self.as_user(self.cr_a).delete(f'{POSTS}{self.alice_post.id}/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(Post.objects.filter(id=self.alice_post.id).exists())

    def test_author_may_delete_their_own_post(self):
        res = self.as_user(self.alice).delete(f'{POSTS}{self.alice_post.id}/')
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Post.objects.filter(id=self.alice_post.id).exists())

    def test_restore_undoes_a_removal(self):
        self.as_user(self.cr_a).post(self.remove_url(self.alice_post), {'reason': 'mistake'})
        res = self.as_user(self.cr_a).post(f'{POSTS}{self.alice_post.id}/restore/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.alice_post.refresh_from_db()
        self.assertFalse(self.alice_post.is_removed)
        self.assertIsNone(self.alice_post.removed_by)
        self.assertEqual(self.alice_post.removed_reason, '')

    def test_moderator_cannot_reach_a_sibling_section(self):
        res = self.as_user(self.cr_a).post(self.remove_url(self.bob_post), {'reason': 'no'})
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_moderator_cannot_reach_above_their_own_bubble(self):
        """A CR of Section A has no say over the semester that contains it.

        They can *read* the semester post - that is how broadcasts work - but
        authority runs downward only, so removing it is refused.
        """
        res = self.as_user(self.cr_a).post(self.remove_url(self.sem5_post), {'reason': 'no'})
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.sem5_post.refresh_from_db()
        self.assertFalse(self.sem5_post.is_removed)

    def test_owner_of_the_programme_may_remove_in_any_section(self):
        res = self.as_user(self.teacher).post(self.remove_url(self.alice_post), {'reason': 'x'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)

    def test_plain_member_cannot_remove(self):
        res = self.as_user(self.dave).post(self.remove_url(self.alice_post), {'reason': 'x'})
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)


class CommentModerationTests(ForumFixtureMixin, APITestCase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.parent = Comment.objects.create(
            post=cls.alice_post, author=cls.dave, body='This is rude',
        )
        cls.reply = Comment.objects.create(
            post=cls.alice_post, author=cls.alice, parent=cls.parent, body='Please stop',
        )

    def thread(self, user):
        res = self.as_user(user).get(f'{POSTS}{self.alice_post.id}/comments/')
        return {row['id']: row for row in res.json()}

    def test_removed_comment_is_tombstoned_but_keeps_its_replies(self):
        self.as_user(self.cr_a).post(
            f'{COMMENTS}{self.parent.id}/remove/', {'reason': 'Be civil'},
        )
        thread = self.thread(self.alice)
        self.assertIn(self.parent.id, thread, 'the tombstone holds the reply in place')
        self.assertIn(self.reply.id, thread)
        self.assertEqual(thread[self.parent.id]['body'], '')
        self.assertIsNone(thread[self.parent.id]['author'])

    def test_removal_says_who_acted_and_why(self):
        """The difference from a plain deletion: a removal is accountable."""
        self.as_user(self.cr_a).post(
            f'{COMMENTS}{self.parent.id}/remove/', {'reason': 'Be civil'},
        )
        row = self.thread(self.alice)[self.parent.id]
        self.assertTrue(row['is_removed'])
        self.assertFalse(row['is_deleted'])
        self.assertEqual(row['removed_reason'], 'Be civil')
        self.assertEqual(row['removed_by_detail']['username'], 'cr_a')

    def test_author_deletion_is_not_a_removal(self):
        self.as_user(self.dave).delete(f'{COMMENTS}{self.parent.id}/')
        row = self.thread(self.alice)[self.parent.id]
        self.assertTrue(row['is_deleted'])
        self.assertFalse(row['is_removed'])
        self.assertIsNone(row['removed_by_detail'])

    def test_moderator_cannot_hard_delete_a_comment(self):
        res = self.as_user(self.cr_a).delete(f'{COMMENTS}{self.parent.id}/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_restore_brings_the_comment_back(self):
        self.as_user(self.cr_a).post(f'{COMMENTS}{self.parent.id}/remove/', {'reason': 'x'})
        self.as_user(self.cr_a).post(f'{COMMENTS}{self.parent.id}/restore/')
        row = self.thread(self.alice)[self.parent.id]
        self.assertFalse(row['is_removed'])
        self.assertEqual(row['body'], 'This is rude')


class ReportTests(ForumFixtureMixin, APITestCase):
    def test_member_can_report_a_post_they_can_see(self):
        res = self.as_user(self.dave).post(
            REPORTS, {'post': self.alice_post.id, 'reason': 'off_topic', 'detail': 'not about class'},
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Report.objects.count(), 1)

    def test_reporting_twice_is_refused(self):
        payload = {'post': self.alice_post.id, 'reason': 'spam'}
        self.as_user(self.dave).post(REPORTS, payload)
        res = self.as_user(self.dave).post(REPORTS, payload)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cannot_report_a_post_in_a_sibling_section(self):
        res = self.as_user(self.alice).post(REPORTS, {'post': self.bob_post.id, 'reason': 'spam'})
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_must_target_exactly_one_of_post_or_comment(self):
        res = self.as_user(self.dave).post(REPORTS, {'reason': 'spam'})
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_queue_shows_only_bubbles_you_moderate(self):
        self.as_user(self.dave).post(REPORTS, {'post': self.alice_post.id, 'reason': 'spam'})
        self.as_user(self.bob).post(REPORTS, {'post': self.bob_post.id, 'reason': 'spam'})

        res = self.as_user(self.cr_a).get(REPORTS)
        titles = {row['post_title'] for row in res.json()['results']}
        self.assertEqual(titles, {self.alice_post.title})

    def test_plain_member_sees_an_empty_queue(self):
        self.as_user(self.dave).post(REPORTS, {'post': self.alice_post.id, 'reason': 'spam'})
        res = self.as_user(self.dave).get(REPORTS)
        self.assertEqual(res.json()['count'], 0)

    def test_moderator_resolves_a_report(self):
        self.as_user(self.dave).post(REPORTS, {'post': self.alice_post.id, 'reason': 'spam'})
        report = Report.objects.get()
        res = self.as_user(self.cr_a).patch(f'{REPORTS}{report.id}/', {'status': 'actioned'})
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        report.refresh_from_db()
        self.assertEqual(report.status, Report.Status.ACTIONED)
        self.assertEqual(report.reviewed_by, self.cr_a)
        self.assertIsNotNone(report.reviewed_at)


class PostReadTests(ForumFixtureMixin, APITestCase):
    def test_marking_a_post_read_flips_is_read(self):
        detail = f'{POSTS}{self.alice_post.id}/'
        self.assertFalse(self.as_user(self.dave).get(detail).json()['is_read'])

        res = self.as_user(self.dave).post(f'{detail}read/')
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertTrue(self.as_user(self.dave).get(detail).json()['is_read'])

    def test_read_state_is_per_user(self):
        self.as_user(self.dave).post(f'{POSTS}{self.alice_post.id}/read/')
        res = self.as_user(self.alice).get(f'{POSTS}{self.alice_post.id}/')
        self.assertFalse(res.json()['is_read'])

    def test_read_count_is_the_receipt_a_noticeboard_cannot_give(self):
        detail = f'{POSTS}{self.alice_post.id}/'
        self.assertEqual(self.as_user(self.alice).get(detail).json()['read_count'], 0)

        for reader in (self.dave, self.cr_a, self.alice):
            self.as_user(reader).post(f'{detail}read/')

        self.assertEqual(self.as_user(self.alice).get(detail).json()['read_count'], 3)

    def test_read_count_survives_the_share_join(self):
        """A post accepted elsewhere joins twice; the count must not double."""
        self.as_user(self.dave).post(f'{POSTS}{self.alice_post.id}/read/')
        self.as_user(self.alice).post(
            f'{POSTS}{self.alice_post.id}/share/', {'bubble': self.sec_b.id},
        )
        share = PostShare.objects.get()
        self.as_user(self.cr_b).post(f'{SHARES}{share.id}/accept/')

        res = self.as_user(self.teacher).get(f'{POSTS}{self.alice_post.id}/')
        self.assertEqual(res.json()['read_count'], 1)

    def test_marking_read_twice_is_harmless(self):
        url = f'{POSTS}{self.alice_post.id}/read/'
        self.as_user(self.dave).post(url)
        res = self.as_user(self.dave).post(url)
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)


class PostShareTests(ForumFixtureMixin, APITestCase):
    def share_url(self, post):
        return f'{POSTS}{post.id}/share/'

    def test_sharing_creates_a_pending_request(self):
        res = self.as_user(self.alice).post(
            self.share_url(self.alice_post),
            {'bubble': self.sec_b.id, 'message': 'Farewell is for both sections'},
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        share = PostShare.objects.get()
        self.assertEqual(share.status, PostShare.Status.PENDING)
        self.assertEqual(share.requested_by, self.alice)

    def test_a_pending_share_grants_nothing(self):
        """An open request costs the receiving bubble nothing until it says yes."""
        self.as_user(self.alice).post(self.share_url(self.alice_post), {'bubble': self.sec_b.id})
        res = self.as_user(self.bob).get(f'{POSTS}{self.alice_post.id}/')
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_accepting_lets_the_sibling_read_and_comment(self):
        self.as_user(self.alice).post(self.share_url(self.alice_post), {'bubble': self.sec_b.id})
        share = PostShare.objects.get()

        res = self.as_user(self.cr_b).post(f'{SHARES}{share.id}/accept/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.assertEqual(
            self.as_user(self.bob).get(f'{POSTS}{self.alice_post.id}/').status_code,
            status.HTTP_200_OK,
        )
        # One canonical post means one thread: Section B joins Section A's
        # conversation rather than starting a parallel copy of it.
        res = self.as_user(self.bob).post(
            COMMENTS, {'post': self.alice_post.id, 'body': 'We are in'},
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

    def test_only_the_receiving_bubbles_moderator_may_accept(self):
        """Nobody can push a post into your bubble; you have to pull it in."""
        self.as_user(self.alice).post(self.share_url(self.alice_post), {'bubble': self.sec_b.id})
        share = PostShare.objects.get()

        for user in (self.bob, self.alice, self.cr_a):
            res = self.as_user(user).post(f'{SHARES}{share.id}/accept/')
            self.assertIn(
                res.status_code,
                (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND),
                f'{user.username} should not be able to accept',
            )
        share.refresh_from_db()
        self.assertEqual(share.status, PostShare.Status.PENDING)

    def test_rejecting_leaves_the_post_invisible(self):
        self.as_user(self.alice).post(self.share_url(self.alice_post), {'bubble': self.sec_b.id})
        share = PostShare.objects.get()
        self.as_user(self.cr_b).post(f'{SHARES}{share.id}/reject/')

        res = self.as_user(self.bob).get(f'{POSTS}{self.alice_post.id}/')
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_share_where_the_tree_already_reaches(self):
        for bubble in (self.sem5, self.campus, self.dbms):
            res = self.as_user(self.alice).post(
                self.share_url(self.alice_post), {'bubble': bubble.id},
            )
            self.assertEqual(
                res.status_code, status.HTTP_400_BAD_REQUEST,
                f'{bubble.name} already sees this post',
            )

    def test_cannot_share_the_same_post_twice(self):
        self.as_user(self.alice).post(self.share_url(self.alice_post), {'bubble': self.sec_b.id})
        res = self.as_user(self.alice).post(
            self.share_url(self.alice_post), {'bubble': self.sec_b.id},
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_an_accepted_share_does_not_duplicate_the_post(self):
        """The teacher can see both sections, so the post matches twice."""
        self.as_user(self.alice).post(self.share_url(self.alice_post), {'bubble': self.sec_b.id})
        share = PostShare.objects.get()
        self.as_user(self.cr_b).post(f'{SHARES}{share.id}/accept/')

        res = self.as_user(self.teacher).get(POSTS)
        ids = [row['id'] for row in res.json()['results']]
        self.assertEqual(ids.count(self.alice_post.id), 1)

    def test_moderator_sees_pending_shares_for_their_bubble(self):
        self.as_user(self.alice).post(self.share_url(self.alice_post), {'bubble': self.sec_b.id})

        res = self.as_user(self.cr_b).get(SHARES, {'status': 'pending'})
        self.assertEqual(res.json()['count'], 1)
        self.assertEqual(res.json()['results'][0]['origin_bubble_name'], 'Section A')

    def test_requester_can_track_their_own_request(self):
        self.as_user(self.alice).post(self.share_url(self.alice_post), {'bubble': self.sec_b.id})
        res = self.as_user(self.alice).get(SHARES)
        self.assertEqual(res.json()['count'], 1)

    def test_unrelated_member_sees_no_share_queue(self):
        self.as_user(self.alice).post(self.share_url(self.alice_post), {'bubble': self.sec_b.id})
        res = self.as_user(self.eve).get(SHARES)
        self.assertEqual(res.json()['count'], 0)
