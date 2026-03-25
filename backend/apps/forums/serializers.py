from rest_framework import serializers

from apps.accounts.serializers import UserSerializer

from .models import Comment, Forum, PollOption, PollVote, Post, Vote


class ForumSerializer(serializers.ModelSerializer):
    posts_count = serializers.SerializerMethodField()

    class Meta:
        model = Forum
        fields = (
            'id', 'bubble', 'title', 'description', 'forum_type',
            'allow_comments', 'is_locked', 'created_by', 'posts_count',
            'created_at', 'updated_at',
        )
        read_only_fields = ('id', 'created_by', 'created_at', 'updated_at')

    def get_posts_count(self, obj: Forum) -> int:
        return obj.posts.count()


class PollOptionSerializer(serializers.ModelSerializer):
    votes_count = serializers.SerializerMethodField()

    class Meta:
        model = PollOption
        fields = ('id', 'text', 'order', 'votes_count')

    def get_votes_count(self, obj: PollOption) -> int:
        return obj.votes.count()


class PostSerializer(serializers.ModelSerializer):
    author_detail = UserSerializer(source='author', read_only=True)
    score = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()
    poll_options = PollOptionSerializer(many=True, read_only=True)
    poll_options_input = serializers.ListField(
        child=serializers.CharField(max_length=255), required=False, write_only=True,
    )

    class Meta:
        model = Post
        fields = (
            'id', 'forum', 'title', 'body', 'author', 'author_detail',
            'is_pinned', 'is_locked', 'score', 'comments_count',
            'poll_options', 'poll_options_input',
            'created_at', 'updated_at',
        )
        read_only_fields = ('id', 'author', 'created_at', 'updated_at')

    def get_score(self, obj: Post) -> int:
        return sum(v.value for v in obj.votes.all())

    def get_comments_count(self, obj: Post) -> int:
        return obj.comments.filter(is_deleted=False).count()

    def create(self, validated_data):
        options = validated_data.pop('poll_options_input', [])
        post = super().create(validated_data)
        if post.forum.forum_type == 'poll':
            for idx, text in enumerate(options):
                PollOption.objects.create(post=post, text=text, order=idx)
        return post


class CommentSerializer(serializers.ModelSerializer):
    author_detail = UserSerializer(source='author', read_only=True)
    score = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = (
            'id', 'post', 'parent', 'author', 'author_detail',
            'body', 'is_deleted', 'score', 'created_at', 'updated_at',
        )
        read_only_fields = ('id', 'author', 'is_deleted', 'created_at', 'updated_at')

    def get_score(self, obj: Comment) -> int:
        return sum(v.value for v in obj.votes.all())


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
