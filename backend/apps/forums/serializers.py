from rest_framework import serializers

from apps.accounts.serializers import PublicUserSerializer
from apps.bubbles.models import PermissionLevel
from apps.bubbles.permissions import has_at_least, visible_bubble_ids

from .models import (
    Comment,
    Forum,
    ForumType,
    PollOption,
    PollVote,
    Post,
    PostRead,
    PostShare,
    Report,
    Vote,
)


def user_can_post_in(user, forum: Forum) -> bool:
    """Whether `user` may create a post in `forum`.

    Single source of truth for the rule, mirrored by PostViewSet.perform_create.
    The frontend reads this rather than re-deriving it, because the rule is not
    "do I have a level here" - a student has no level on the campus bubble yet
    may still post in its discussion forum.
    """
    if user is None or not user.is_authenticated or forum.is_locked:
        return False
    visible = visible_bubble_ids(user)
    if visible is not None and forum.bubble_id not in visible:
        return False
    if forum.forum_type in (ForumType.NOTICE, ForumType.POLL):
        return has_at_least(user, forum.bubble, PermissionLevel.MOD)
    return True


class ForumSerializer(serializers.ModelSerializer):
    posts_count = serializers.SerializerMethodField()
    bubble_name = serializers.CharField(source='bubble.name', read_only=True)
    can_post = serializers.SerializerMethodField()

    class Meta:
        model = Forum
        fields = (
            'id', 'bubble', 'bubble_name', 'title', 'description', 'forum_type',
            'allow_comments', 'is_locked', 'created_by', 'posts_count', 'can_post',
            'created_at', 'updated_at',
        )
        read_only_fields = ('id', 'created_by', 'created_at', 'updated_at')

    def get_posts_count(self, obj: Forum) -> int:
        return obj.posts.count()

    def get_can_post(self, obj: Forum) -> bool:
        request = self.context.get('request')
        return user_can_post_in(getattr(request, 'user', None), obj)


class ForumBriefSerializer(serializers.ModelSerializer):
    """Just enough forum for a post card to say where it lives."""

    bubble_name = serializers.CharField(source='bubble.name', read_only=True)

    class Meta:
        model = Forum
        fields = ('id', 'title', 'forum_type', 'allow_comments', 'is_locked', 'bubble', 'bubble_name')


class PollOptionSerializer(serializers.ModelSerializer):
    votes_count = serializers.SerializerMethodField()

    class Meta:
        model = PollOption
        fields = ('id', 'text', 'order', 'votes_count')

    def get_votes_count(self, obj: PollOption) -> int:
        return obj.votes.count()


class PostSerializer(serializers.ModelSerializer):
    author_detail = PublicUserSerializer(source='author', read_only=True)
    forum_detail = ForumBriefSerializer(source='forum', read_only=True)
    score = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()
    my_vote = serializers.SerializerMethodField()
    my_poll_option = serializers.SerializerMethodField()
    poll_options = PollOptionSerializer(many=True, read_only=True)
    poll_options_input = serializers.ListField(
        child=serializers.CharField(max_length=255), required=False, write_only=True,
    )
    removed_by_detail = PublicUserSerializer(source='removed_by', read_only=True)
    is_read = serializers.SerializerMethodField()
    read_count = serializers.SerializerMethodField()
    can_moderate = serializers.SerializerMethodField()
    shared_into = serializers.SerializerMethodField()
    top_reply = serializers.SerializerMethodField()

    class Meta:
        model = Post
        fields = (
            'id', 'forum', 'forum_detail', 'title', 'body', 'author', 'author_detail',
            'is_pinned', 'is_locked', 'score', 'comments_count',
            'my_vote', 'my_poll_option', 'poll_options', 'poll_options_input',
            'is_removed', 'removed_reason', 'removed_by_detail',
            'is_read', 'read_count', 'can_moderate', 'shared_into', 'top_reply',
            'created_at', 'updated_at',
        )
        read_only_fields = (
            'id', 'author', 'created_at', 'updated_at',
            'is_removed', 'removed_reason',
        )

    def get_score(self, obj: Post) -> int:
        return sum(v.value for v in obj.votes.all())

    def get_comments_count(self, obj: Post) -> int:
        return obj.comments.filter(is_deleted=False, is_removed=False).count()

    def get_is_read(self, obj: Post) -> bool:
        user = self._user()
        if user is None:
            return False
        return PostRead.objects.filter(user=user, post=obj).exists()

    def get_read_count(self, obj: Post) -> int:
        """How many people have acknowledged this.

        Only meaningful on notices, where the UI shows it back to the author -
        a teacher posting an exam date learns that 31 of 43 have seen it, which
        is the one thing a paper noticeboard can never tell them.

        Reads the viewset's annotation; falls back to a query for the odd
        caller that builds a Post outside that queryset.
        """
        annotated = getattr(obj, 'read_count', None)
        return annotated if annotated is not None else obj.reads.count()

    def get_can_moderate(self, obj: Post) -> bool:
        """Drives whether the UI offers remove/restore at all."""
        user = self._user()
        if user is None:
            return False
        return has_at_least(user, obj.forum.bubble, PermissionLevel.MOD)

    def get_top_reply(self, obj: Post):
        """The reply that answers the question, if a teacher gave one.

        Shown on the front of a slip so "sir replied" is visible from the
        board. Reads the viewset's prefetch; absent it, this stays None rather
        than firing a query per card.
        """
        replies = getattr(obj, 'authoritative_replies', None)
        if not replies:
            return None
        reply = replies[0]
        return {
            'id': reply.id,
            'body': reply.body,
            'author_detail': PublicUserSerializer(reply.author).data if reply.author else None,
        }

    def get_shared_into(self, obj: Post):
        """Bubbles that accepted this post, so a card can say where else it ran."""
        return [
            {'bubble': s.bubble_id, 'bubble_name': s.bubble.name}
            for s in obj.shares.filter(status=PostShare.Status.ACCEPTED).select_related('bubble')
        ]

    def _user(self):
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        return user if user is not None and user.is_authenticated else None

    def get_my_vote(self, obj: Post):
        """The viewer's vote, so the arrow can render in its active state.

        Reads the prefetched `votes` rather than querying: the list endpoint
        prefetches them, so this stays free per row.
        """
        user = self._user()
        if user is None:
            return None
        for v in obj.votes.all():
            if v.user_id == user.id:
                return v.value
        return None

    def get_my_poll_option(self, obj: Post):
        user = self._user()
        if user is None or not obj.poll_options.exists():
            return None
        vote = PollVote.objects.filter(option__post=obj, user=user).first()
        return vote.option_id if vote else None

    def create(self, validated_data):
        options = validated_data.pop('poll_options_input', [])
        post = super().create(validated_data)
        if post.forum.forum_type == 'poll':
            for idx, text in enumerate(options):
                PollOption.objects.create(post=post, text=text, order=idx)
        return post


class CommentSerializer(serializers.ModelSerializer):
    author_detail = PublicUserSerializer(source='author', read_only=True)
    score = serializers.SerializerMethodField()
    my_vote = serializers.SerializerMethodField()
    removed_by_detail = PublicUserSerializer(source='removed_by', read_only=True)
    can_moderate = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = (
            'id', 'post', 'parent', 'author', 'author_detail',
            'body', 'is_deleted', 'is_removed', 'removed_reason', 'removed_by_detail',
            'can_moderate', 'score', 'my_vote', 'created_at', 'updated_at',
        )
        read_only_fields = (
            'id', 'author', 'is_deleted', 'is_removed', 'removed_reason',
            'created_at', 'updated_at',
        )

    def get_can_moderate(self, obj: Comment) -> bool:
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user is None or not user.is_authenticated:
            return False
        return has_at_least(user, obj.post.forum.bubble, PermissionLevel.MOD)

    def get_score(self, obj: Comment) -> int:
        return sum(v.value for v in obj.votes.all())

    def get_my_vote(self, obj: Comment):
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user is None or not user.is_authenticated:
            return None
        for v in obj.votes.all():
            if v.user_id == user.id:
                return v.value
        return None

    def to_representation(self, instance: Comment):
        data = super().to_representation(instance)
        if instance.is_hidden:
            # A tombstone holds its place so replies stay attached, but it must
            # not carry the text or say who wrote it. Moderator removals keep
            # `removed_reason` and `removed_by_detail`: the point of removal
            # over deletion is that the reader can see it was a decision and
            # who made it.
            data.update(body='', author=None, author_detail=None, score=0, my_vote=None)
        return data


class VoteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vote
        fields = ('id', 'user', 'post', 'comment', 'value', 'created_at')
        read_only_fields = ('id', 'user', 'created_at')


class PollVoteSerializer(serializers.ModelSerializer):
    class Meta:
        model = PollVote
        fields = ('id', 'option', 'user', 'created_at')
        read_only_fields = ('id', 'user', 'created_at')


class ReportSerializer(serializers.ModelSerializer):
    reporter_detail = PublicUserSerializer(source='reporter', read_only=True)
    post_title = serializers.CharField(source='post.title', read_only=True, default=None)
    comment_body = serializers.CharField(source='comment.body', read_only=True, default=None)
    bubble_name = serializers.SerializerMethodField()

    class Meta:
        model = Report
        fields = (
            'id', 'reporter', 'reporter_detail', 'post', 'post_title',
            'comment', 'comment_body', 'bubble_name', 'reason', 'detail',
            'status', 'reviewed_by', 'reviewed_at', 'created_at',
        )
        read_only_fields = ('id', 'reporter', 'reviewed_by', 'reviewed_at', 'created_at')

    def get_bubble_name(self, obj: Report) -> str:
        return obj.bubble.name

    def validate(self, attrs):
        # Mirrors the database's report_target_exactly_one constraint, so the
        # caller gets a 400 with a sentence rather than an IntegrityError.
        # Creation only: what a report points at never changes, and a moderator
        # PATCHing `status` sends neither field.
        if self.instance is not None:
            return attrs
        post = attrs.get('post')
        comment = attrs.get('comment')
        if bool(post) == bool(comment):
            raise serializers.ValidationError('Report exactly one of post or comment.')
        return attrs


class PostShareSerializer(serializers.ModelSerializer):
    post_title = serializers.CharField(source='post.title', read_only=True)
    post_author = PublicUserSerializer(source='post.author', read_only=True)
    origin_bubble_name = serializers.CharField(source='post.forum.bubble.name', read_only=True)
    bubble_name = serializers.CharField(source='bubble.name', read_only=True)
    requested_by_detail = PublicUserSerializer(source='requested_by', read_only=True)

    class Meta:
        model = PostShare
        fields = (
            'id', 'post', 'post_title', 'post_author', 'origin_bubble_name',
            'bubble', 'bubble_name', 'message', 'status',
            'requested_by', 'requested_by_detail',
            'reviewed_by', 'reviewed_at', 'created_at',
        )
        read_only_fields = (
            'id', 'status', 'requested_by', 'reviewed_by', 'reviewed_at', 'created_at',
        )
