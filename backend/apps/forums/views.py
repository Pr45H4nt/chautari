from django.shortcuts import get_object_or_404
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.bubbles.models import PermissionLevel
from apps.bubbles.permissions import has_at_least

from .models import Comment, Forum, ForumType, PollOption, PollVote, Post, Vote
from .serializers import (
    CommentSerializer,
    ForumSerializer,
    PollVoteSerializer,
    PostSerializer,
    VoteSerializer,
)


class ForumViewSet(viewsets.ModelViewSet):
    queryset = Forum.objects.select_related('bubble', 'created_by').all()
    serializer_class = ForumSerializer
    permission_classes = (permissions.IsAuthenticated,)
    filterset_fields = ('bubble', 'forum_type', 'is_locked')
    search_fields = ('title', 'description')
    ordering_fields = ('created_at', 'title')

    def perform_create(self, serializer):
        bubble = serializer.validated_data['bubble']
        forum_type = serializer.validated_data['forum_type']
        # Notice and Poll forums require at least Mod on the bubble.
        if forum_type in (ForumType.NOTICE, ForumType.POLL):
            if not has_at_least(self.request.user, bubble, PermissionLevel.MOD):
                self.permission_denied(
                    self.request,
                    message='Only moderators may create notice or poll forums.',
                )
        else:
            # Discussion forums: any member of the bubble (or descendant) can create.
            if not has_at_least(self.request.user, bubble, PermissionLevel.MEMBER):
                self.permission_denied(
                    self.request,
                    message='You must be a member of this bubble to create a forum.',
                )
        serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        forum = self.get_object()
        if not has_at_least(self.request.user, forum.bubble, PermissionLevel.MOD):
            self.permission_denied(self.request, message='Only moderators may edit this forum.')
        serializer.save()

    def perform_destroy(self, instance):
        if not has_at_least(self.request.user, instance.bubble, PermissionLevel.OWNER):
            self.permission_denied(self.request, message='Only owners may delete this forum.')
        instance.delete()


class PostViewSet(viewsets.ModelViewSet):
    queryset = Post.objects.select_related('forum', 'forum__bubble', 'author').prefetch_related('votes', 'poll_options')
    serializer_class = PostSerializer
    permission_classes = (permissions.IsAuthenticated,)
    filterset_fields = ('forum', 'author', 'is_pinned', 'is_locked')
    search_fields = ('title', 'body')
    ordering_fields = ('created_at', 'updated_at')

    def perform_create(self, serializer):
        forum: Forum = serializer.validated_data['forum']
        if forum.is_locked:
            self.permission_denied(self.request, message='Forum is locked.')
        # Notice posts: only mods+ may post. Poll posts: only mods+ may post.
        if forum.forum_type in (ForumType.NOTICE, ForumType.POLL):
            if not has_at_least(self.request.user, forum.bubble, PermissionLevel.MOD):
                self.permission_denied(
                    self.request,
                    message='Only moderators may post in notice or poll forums.',
                )
        serializer.save(author=self.request.user)

    def perform_update(self, serializer):
        post = self.get_object()
        if post.author_id != self.request.user.id and not has_at_least(
            self.request.user, post.forum.bubble, PermissionLevel.MOD,
        ):
            self.permission_denied(self.request, message='Cannot edit a post you did not author.')
        serializer.save()

    def perform_destroy(self, instance):
        if instance.author_id != self.request.user.id and not has_at_least(
            self.request.user, instance.forum.bubble, PermissionLevel.MOD,
        ):
            self.permission_denied(self.request, message='Cannot delete a post you did not author.')
        instance.delete()

    @action(detail=True, methods=['post'])
    def vote(self, request, pk=None):
        post = self.get_object()
        value = int(request.data.get('value', 0))
        if value not in (1, -1):
            return Response({'detail': 'value must be 1 or -1.'}, status=status.HTTP_400_BAD_REQUEST)
        vote, _ = Vote.objects.update_or_create(
            user=request.user, post=post,
            defaults={'value': value},
        )
        return Response(VoteSerializer(vote).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['delete'], url_path='vote/clear')
    def clear_vote(self, request, pk=None):
        post = self.get_object()
        Vote.objects.filter(user=request.user, post=post).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'], url_path='poll/vote')
    def poll_vote(self, request, pk=None):
        post = self.get_object()
        if post.forum.forum_type != ForumType.POLL:
            return Response({'detail': 'Not a poll post.'}, status=status.HTTP_400_BAD_REQUEST)
        option_id = request.data.get('option')
        option = get_object_or_404(PollOption, pk=option_id, post=post)
        # Replace any prior vote on a different option of the same poll
        PollVote.objects.filter(user=request.user, option__post=post).delete()
        pv = PollVote.objects.create(user=request.user, option=option)
        return Response(PollVoteSerializer(pv).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'])
    def comments(self, request, pk=None):
        post = self.get_object()
        qs = post.comments.filter(is_deleted=False).select_related('author')
        return Response(CommentSerializer(qs, many=True).data)


class CommentViewSet(viewsets.ModelViewSet):
    queryset = Comment.objects.filter(is_deleted=False).select_related('post', 'post__forum', 'post__forum__bubble', 'author')
    serializer_class = CommentSerializer
    permission_classes = (permissions.IsAuthenticated,)
    filterset_fields = ('post', 'parent', 'author')

    def perform_create(self, serializer):
        post: Post = serializer.validated_data['post']
        if not post.forum.allow_comments:
            self.permission_denied(self.request, message='Comments are disabled on this forum.')
        if post.is_locked:
            self.permission_denied(self.request, message='Post is locked.')
        serializer.save(author=self.request.user)

    def perform_update(self, serializer):
        comment = self.get_object()
        if comment.author_id != self.request.user.id and not has_at_least(
            self.request.user, comment.post.forum.bubble, PermissionLevel.MOD,
        ):
            self.permission_denied(self.request, message='Cannot edit a comment you did not author.')
        serializer.save()

    def perform_destroy(self, instance):
        # Soft delete: keep the row so threads stay intact.
        if instance.author_id != self.request.user.id and not has_at_least(
            self.request.user, instance.post.forum.bubble, PermissionLevel.MOD,
        ):
            self.permission_denied(self.request, message='Cannot delete a comment you did not author.')
        instance.is_deleted = True
        instance.body = '[deleted]'
        instance.save(update_fields=['is_deleted', 'body', 'updated_at'])

    @action(detail=True, methods=['post'])
    def vote(self, request, pk=None):
        comment = self.get_object()
        value = int(request.data.get('value', 0))
        if value not in (1, -1):
            return Response({'detail': 'value must be 1 or -1.'}, status=status.HTTP_400_BAD_REQUEST)
        vote, _ = Vote.objects.update_or_create(
            user=request.user, comment=comment,
            defaults={'value': value},
        )
        return Response(VoteSerializer(vote).data)
