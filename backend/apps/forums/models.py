from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.bubbles.models import Bubble


class ForumType(models.TextChoices):
    NOTICE = 'notice', 'Notice'
    DISCUSSION = 'discussion', 'Discussion'
    POLL = 'poll', 'Poll'


class Forum(models.Model):
    """A forum lives inside a Bubble and groups posts of one type."""

    bubble = models.ForeignKey(Bubble, on_delete=models.CASCADE, related_name='forums')
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    forum_type = models.CharField(max_length=16, choices=ForumType.choices)
    allow_comments = models.BooleanField(default=True)
    is_locked = models.BooleanField(default=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='created_forums',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ('-created_at',)

    def __str__(self) -> str:
        return f'{self.title} [{self.get_forum_type_display()}]'


class Moderated(models.Model):
    """Removal by a moderator: reversible, attributed, and distinct from deletion.

    An author *deletes* their own content; a moderator *removes* someone else's.
    Collapsing the two would make a moderator's action indistinguishable from
    the author changing their mind, and would leave no record of who acted. The
    row always survives so the action can be undone and audited.
    """

    is_removed = models.BooleanField(default=False)
    removed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='+',
    )
    removed_reason = models.CharField(max_length=255, blank=True)
    removed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        abstract = True

    def mark_removed(self, by, reason: str = '') -> None:
        self.is_removed = True
        self.removed_by = by
        self.removed_reason = reason
        self.removed_at = timezone.now()
        self.save(update_fields=['is_removed', 'removed_by', 'removed_reason', 'removed_at'])

    def mark_restored(self) -> None:
        self.is_removed = False
        self.removed_by = None
        self.removed_reason = ''
        self.removed_at = None
        self.save(update_fields=['is_removed', 'removed_by', 'removed_reason', 'removed_at'])


class Post(Moderated):
    forum = models.ForeignKey(Forum, on_delete=models.CASCADE, related_name='posts')
    title = models.CharField(max_length=255)
    body = models.TextField(blank=True)
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True,
        related_name='posts',
    )
    is_pinned = models.BooleanField(default=False)
    is_locked = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ('-is_pinned', '-created_at')

    def __str__(self) -> str:
        return self.title


class Comment(Moderated):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name='comments')
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True,
        related_name='comments',
    )
    parent = models.ForeignKey(
        'self', null=True, blank=True, on_delete=models.CASCADE, related_name='replies',
    )
    body = models.TextField()
    is_deleted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ('created_at',)

    @property
    def is_hidden(self) -> bool:
        """Either flavour of gone: the thread renders both as a tombstone."""
        return self.is_deleted or self.is_removed


class Vote(models.Model):
    """+1 / -1 reaction on a post or comment (one of each per user)."""

    class Value(models.IntegerChoices):
        UP = 1, 'Up'
        DOWN = -1, 'Down'

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='votes')
    post = models.ForeignKey(Post, on_delete=models.CASCADE, null=True, blank=True, related_name='votes')
    comment = models.ForeignKey(Comment, on_delete=models.CASCADE, null=True, blank=True, related_name='votes')
    value = models.SmallIntegerField(choices=Value.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=('user', 'post'), name='vote_unique_post', condition=models.Q(post__isnull=False)),
            models.UniqueConstraint(fields=('user', 'comment'), name='vote_unique_comment', condition=models.Q(comment__isnull=False)),
            models.CheckConstraint(
                condition=(
                    models.Q(post__isnull=False, comment__isnull=True)
                    | models.Q(post__isnull=True, comment__isnull=False)
                ),
                name='vote_target_exactly_one',
            ),
        ]


class PollOption(models.Model):
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name='poll_options')
    text = models.CharField(max_length=255)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ('order', 'id')


class PollVote(models.Model):
    option = models.ForeignKey(PollOption, on_delete=models.CASCADE, related_name='votes')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='poll_votes')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            # One vote per user per poll (= per Post). Enforced at app level
            # in the create endpoint since we want a per-post uniqueness check.
            models.UniqueConstraint(fields=('option', 'user'), name='pollvote_unique_per_option'),
        ]


class Report(models.Model):
    """A member flagging a post or comment for a moderator to look at.

    Reporting is what makes moderation a workflow rather than a moderator
    happening to scroll past something. Same two-nullable-FK shape as Vote so
    the "exactly one target" rule stays a database constraint.
    """

    class Reason(models.TextChoices):
        SPAM = 'spam', 'Spam or advertising'
        OFF_TOPIC = 'off_topic', 'Off topic for this bubble'
        ABUSE = 'abuse', 'Abusive or harassing'
        OTHER = 'other', 'Something else'

    class Status(models.TextChoices):
        OPEN = 'open', 'Open'
        ACTIONED = 'actioned', 'Actioned'
        DISMISSED = 'dismissed', 'Dismissed'

    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='reports',
    )
    post = models.ForeignKey(Post, on_delete=models.CASCADE, null=True, blank=True, related_name='reports')
    comment = models.ForeignKey(Comment, on_delete=models.CASCADE, null=True, blank=True, related_name='reports')
    reason = models.CharField(max_length=16, choices=Reason.choices, default=Reason.OTHER)
    detail = models.TextField(blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='reviewed_reports',
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('-created_at',)
        constraints = [
            # One report per user per item: re-reporting is not a vote.
            models.UniqueConstraint(fields=('reporter', 'post'), name='report_unique_post', condition=models.Q(post__isnull=False)),
            models.UniqueConstraint(fields=('reporter', 'comment'), name='report_unique_comment', condition=models.Q(comment__isnull=False)),
            models.CheckConstraint(
                condition=(
                    models.Q(post__isnull=False, comment__isnull=True)
                    | models.Q(post__isnull=True, comment__isnull=False)
                ),
                name='report_target_exactly_one',
            ),
        ]

    @property
    def bubble(self) -> Bubble:
        """The bubble whose moderators own this report."""
        target_post = self.post or self.comment.post
        return target_post.forum.bubble


class PostRead(models.Model):
    """Marks that `user` has opened `post`.

    Exists so the home screen's attention strip can empty. A notice with no
    read state demands attention forever, and an alert that never clears stops
    being read at all.
    """

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='post_reads')
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name='reads')
    read_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = (('user', 'post'),)


class PostShare(models.Model):
    """A post invited into another bubble, pending that bubble's approval.

    The tree gives reach upward and downward but never sideways, so the only
    way to address a sibling section today is to post above both and spam
    everyone else underneath. A share targets siblings exactly.

    The direction matters: nobody can push a post into your bubble. A moderator
    of the *receiving* bubble has to accept it, so a bubble's contents stay
    that bubble's decision.
    """

    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        ACCEPTED = 'accepted', 'Accepted'
        REJECTED = 'rejected', 'Rejected'

    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name='shares')
    bubble = models.ForeignKey(Bubble, on_delete=models.CASCADE, related_name='shared_posts')
    message = models.TextField(blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='requested_shares',
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='reviewed_shares',
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('-created_at',)
        unique_together = (('post', 'bubble'),)


def post_visibility_q(visible_ids, prefix: str = '') -> models.Q:
    """Where a post may be read from: its own bubble, or one that accepted it.

    `prefix` walks the relation from another model - '' from Post itself,
    'post__' from Comment. Callers must de-duplicate, since a post accepted
    into two bubbles you can see joins twice.
    """
    return (
        models.Q(**{f'{prefix}forum__bubble_id__in': visible_ids})
        | models.Q(**{
            f'{prefix}shares__bubble_id__in': visible_ids,
            f'{prefix}shares__status': PostShare.Status.ACCEPTED,
        })
    )
