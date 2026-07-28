from django.db.models import Count, Prefetch, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.accounts.models import Role
from apps.bubbles.models import Bubble, PermissionLevel
from apps.bubbles.permissions import (
    has_at_least,
    moderated_bubble_ids,
    visible_bubble_ids,
)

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
    post_visibility_q,
)
from .serializers import (
    CommentSerializer,
    ForumSerializer,
    PollVoteSerializer,
    PostSerializer,
    PostShareSerializer,
    ReportSerializer,
    VoteSerializer,
)


class ForumViewSet(viewsets.ModelViewSet):
    queryset = Forum.objects.select_related('bubble', 'created_by').all()
    serializer_class = ForumSerializer
    permission_classes = (permissions.IsAuthenticated,)
    filterset_fields = ('bubble', 'forum_type', 'is_locked')
    search_fields = ('title', 'description')
    ordering_fields = ('created_at', 'title')

    def get_queryset(self):
        """Scope reads to bubbles the viewer belongs to, or broadcasts above them.

        Applies to detail routes as well, so fetching a forum by id in a bubble
        you can't see returns 404 rather than leaking it.
        """
        qs = super().get_queryset()
        visible = visible_bubble_ids(self.request.user)
        return qs if visible is None else qs.filter(bubble_id__in=visible)

    def perform_create(self, serializer):
        """Opening a forum is a moderator's job, whatever kind it is.

        Members write *in* forums; deciding which forums a bubble has is how a
        bubble stays legible, so it sits with the people who keep it: a CR or
        teacher holding Mod on the bubble, an Owner above it, or Staff. A
        student with something to say posts in a forum that already exists.
        """
        bubble = serializer.validated_data['bubble']
        if not has_at_least(self.request.user, bubble, PermissionLevel.MOD):
            self.permission_denied(
                self.request,
                message='Only moderators of this bubble may open a forum.',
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
    # read_count is annotated rather than counted per row: a notice showing
    # "31 classmates have read it" would otherwise cost one query per card.
    # distinct=True because the share join below can multiply rows.
    queryset = (
        Post.objects
        .select_related('forum', 'forum__bubble', 'author', 'removed_by')
        .prefetch_related(
            'votes',
            'poll_options',
            # A teacher answering a question *is* the answer, so the card shows
            # it without making you open the slip. One extra query for the whole
            # page rather than one per row.
            Prefetch(
                'comments',
                queryset=(
                    Comment.objects
                    .filter(
                        is_deleted=False, is_removed=False,
                        author__role__in=(Role.TEACHER, Role.STAFF),
                    )
                    .select_related('author')
                    .order_by('-created_at')
                ),
                to_attr='authoritative_replies',
            ),
        )
        .annotate(read_count=Count('reads', distinct=True))
    )
    serializer_class = PostSerializer
    permission_classes = (permissions.IsAuthenticated,)
    # forum__bubble lets a bubble page pull every post beneath it in one call
    # rather than one request per forum.
    # forum__forum_type lets the drawer filter to notices/slips/polls without
    # a second round trip per kind.
    filterset_fields = (
        'forum', 'forum__bubble', 'forum__forum_type', 'author', 'is_pinned', 'is_locked',
    )
    search_fields = ('title', 'body')
    ordering_fields = ('created_at', 'updated_at')

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        visible = visible_bubble_ids(user)
        if visible is not None:
            # distinct(): a post accepted into two bubbles you can read would
            # otherwise come back once per matching share row.
            qs = qs.filter(post_visibility_q(visible)).distinct()

        moderated = moderated_bubble_ids(user)
        if moderated is not None:
            # Removed content stays readable by the moderators who can restore
            # it, and by its author, who would otherwise watch their post
            # vanish with no explanation. Everyone else stops seeing it.
            qs = qs.filter(
                Q(is_removed=False)
                | Q(forum__bubble_id__in=moderated)
                | Q(author=user)
            )
        return qs

    def perform_create(self, serializer):
        forum: Forum = serializer.validated_data['forum']
        if forum.is_locked:
            self.permission_denied(self.request, message='Forum is locked.')

        # You may write where you may read. Same set as the read scope, so a
        # sibling section is out, but the programme and campus above you are in:
        # that is how a student reaches the whole programme without being given
        # authority over it. Post at the lowest bubble that covers your audience.
        visible = visible_bubble_ids(self.request.user)
        if visible is not None and forum.bubble_id not in visible:
            self.permission_denied(
                self.request,
                message='You can only post in bubbles you belong to.',
            )

        # Notices and polls are the authoritative channels, so they stay
        # moderator-only however far up the tree they sit. Discussion forums are
        # where ordinary members talk.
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
        """Deletion belongs to the author. Moderators use `remove` instead.

        A moderator hard-deleting a post would take its whole comment tree with
        it and leave no trace of who did it, which is exactly the power this
        app should not hand to a class representative.
        """
        if instance.author_id != self.request.user.id:
            self.permission_denied(
                self.request,
                message='Only the author may delete a post. Moderators should remove it instead.',
            )
        instance.delete()

    @action(detail=True, methods=['post'])
    def remove(self, request, pk=None):
        """Moderator takedown: reversible, attributed, keeps the thread intact."""
        post = self.get_object()
        if not has_at_least(request.user, post.forum.bubble, PermissionLevel.MOD):
            self.permission_denied(request, message='Only moderators may remove a post.')
        post.mark_removed(request.user, request.data.get('reason', '')[:255])
        return Response(PostSerializer(post, context={'request': request}).data)

    @action(detail=True, methods=['post'])
    def restore(self, request, pk=None):
        post = self.get_object()
        if not has_at_least(request.user, post.forum.bubble, PermissionLevel.MOD):
            self.permission_denied(request, message='Only moderators may restore a post.')
        post.mark_restored()
        return Response(PostSerializer(post, context={'request': request}).data)

    @action(detail=True, methods=['post'])
    def read(self, request, pk=None):
        """Mark this post read, so it drops out of the attention strip."""
        post = self.get_object()
        PostRead.objects.update_or_create(user=request.user, post=post)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['post'])
    def share(self, request, pk=None):
        """Ask a bubble's moderators to carry this post.

        Requesting only needs the ability to read the post: the decision sits
        with the receiving bubble, so an open request costs that bubble
        nothing until one of its moderators says yes.
        """
        post = self.get_object()
        bubble = get_object_or_404(Bubble, pk=request.data.get('bubble'))

        target_bubble = post.forum.bubble
        if bubble.pk == target_bubble.pk:
            return Response(
                {'detail': 'The post already lives in that bubble.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Ancestors and descendants already read this post through the tree;
        # a share there would be a no-op that clutters the moderation queue.
        if bubble.is_ancestor_of(target_bubble) or bubble.is_descendant_of(target_bubble):
            return Response(
                {'detail': 'That bubble can already see this post through the hierarchy.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        share, created = PostShare.objects.get_or_create(
            post=post, bubble=bubble,
            defaults={
                'requested_by': request.user,
                'message': request.data.get('message', ''),
            },
        )
        if not created:
            return Response(
                {'detail': f'This post has already been shared to that bubble ({share.status}).'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            PostShareSerializer(share, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )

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
        """The whole thread, including tombstones that still hold replies.

        Replies hang off their parent, so dropping a deleted comment outright
        would orphan every reply beneath it. A comment that is gone is kept only
        while something live still descends from it; the serializer strips its
        body and author. Author deletions and moderator removals are both
        tombstoned, and the serializer tells them apart.
        """
        post = self.get_object()
        qs = post.comments.select_related('author', 'removed_by').prefetch_related('votes')
        all_comments = list(qs)

        children: dict[int | None, list] = {}
        for c in all_comments:
            children.setdefault(c.parent_id, []).append(c)

        def has_live_descendant(comment) -> bool:
            for child in children.get(comment.id, []):
                if not child.is_hidden or has_live_descendant(child):
                    return True
            return False

        visible = [c for c in all_comments if not c.is_hidden or has_live_descendant(c)]
        return Response(
            CommentSerializer(visible, many=True, context={'request': request}).data,
        )


class CommentViewSet(viewsets.ModelViewSet):
    queryset = Comment.objects.filter(is_deleted=False).select_related(
        'post', 'post__forum', 'post__forum__bubble', 'author', 'removed_by',
    )
    serializer_class = CommentSerializer
    permission_classes = (permissions.IsAuthenticated,)
    filterset_fields = ('post', 'parent', 'author')

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        visible = visible_bubble_ids(user)
        if visible is not None:
            qs = qs.filter(post_visibility_q(visible, prefix='post__')).distinct()

        moderated = moderated_bubble_ids(user)
        if moderated is not None:
            qs = qs.filter(
                Q(is_removed=False)
                | Q(post__forum__bubble_id__in=moderated)
                | Q(author=user)
            )
        return qs

    def perform_create(self, serializer):
        post: Post = serializer.validated_data['post']
        if not post.forum.allow_comments:
            self.permission_denied(self.request, message='Comments are disabled on this forum.')
        if post.is_locked:
            self.permission_denied(self.request, message='Post is locked.')
        # Same rule as posting: you may comment only where you may read. A post
        # accepted into your bubble counts, which is what makes a share a
        # collaboration rather than a copy.
        visible = visible_bubble_ids(self.request.user)
        if visible is not None and not Post.objects.filter(
            pk=post.pk,
        ).filter(post_visibility_q(visible)).exists():
            self.permission_denied(
                self.request,
                message='You can only comment in bubbles you belong to.',
            )
        serializer.save(author=self.request.user)

    def perform_update(self, serializer):
        comment = self.get_object()
        if comment.author_id != self.request.user.id:
            self.permission_denied(self.request, message='Cannot edit a comment you did not author.')
        serializer.save()

    def perform_destroy(self, instance):
        """Author deletion. Soft, so replies keep their place in the thread."""
        if instance.author_id != self.request.user.id:
            self.permission_denied(
                self.request,
                message='Only the author may delete a comment. Moderators should remove it instead.',
            )
        instance.is_deleted = True
        instance.body = '[deleted]'
        instance.save(update_fields=['is_deleted', 'body', 'updated_at'])

    @action(detail=True, methods=['post'])
    def remove(self, request, pk=None):
        comment = self.get_object()
        if not has_at_least(request.user, comment.post.forum.bubble, PermissionLevel.MOD):
            self.permission_denied(request, message='Only moderators may remove a comment.')
        comment.mark_removed(request.user, request.data.get('reason', '')[:255])
        return Response(CommentSerializer(comment, context={'request': request}).data)

    @action(detail=True, methods=['post'])
    def restore(self, request, pk=None):
        comment = self.get_object()
        if not has_at_least(request.user, comment.post.forum.bubble, PermissionLevel.MOD):
            self.permission_denied(request, message='Only moderators may restore a comment.')
        comment.mark_restored()
        return Response(CommentSerializer(comment, context={'request': request}).data)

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


class ReportViewSet(viewsets.ModelViewSet):
    """Members file reports; moderators read and resolve them.

    Anyone may report content they can see, but the queue itself is scoped to
    the bubbles you moderate - a report is only actionable by the people who
    could act on it.
    """

    queryset = Report.objects.select_related(
        'reporter', 'post', 'post__forum', 'comment', 'comment__post', 'comment__post__forum',
    )
    serializer_class = ReportSerializer
    permission_classes = (permissions.IsAuthenticated,)
    filterset_fields = ('status', 'reason')
    http_method_names = ('get', 'post', 'patch', 'head', 'options')

    def get_queryset(self):
        qs = super().get_queryset()
        moderated = moderated_bubble_ids(self.request.user)
        if moderated is None:
            return qs
        return qs.filter(
            Q(post__forum__bubble_id__in=moderated)
            | Q(comment__post__forum__bubble_id__in=moderated)
        )

    def perform_create(self, serializer):
        post = serializer.validated_data.get('post')
        comment = serializer.validated_data.get('comment')
        target_post = post or (comment.post if comment else None)
        if target_post is None:
            self.permission_denied(self.request, message='Report a post or a comment.')

        visible = visible_bubble_ids(self.request.user)
        if visible is not None and not Post.objects.filter(
            pk=target_post.pk,
        ).filter(post_visibility_q(visible)).exists():
            self.permission_denied(self.request, message='You cannot report content you cannot see.')

        # Report is unique per (reporter, item) in the database. Check first so
        # a second report reads as a 400 rather than an IntegrityError.
        if Report.objects.filter(reporter=self.request.user, post=post, comment=comment).exists():
            raise ValidationError('You have already reported this.')
        serializer.save(reporter=self.request.user)

    def perform_update(self, serializer):
        """Only a moderator resolves a report, and get_queryset already
        guarantees the caller moderates the bubble it belongs to."""
        report = self.get_object()
        if not has_at_least(self.request.user, report.bubble, PermissionLevel.MOD):
            self.permission_denied(self.request, message='Only moderators may resolve reports.')
        serializer.save(reviewed_by=self.request.user, reviewed_at=timezone.now())


class PostShareViewSet(viewsets.ReadOnlyModelViewSet):
    """The receiving bubble's inbox: shares waiting on its moderators.

    Creation lives on `POST /posts/{id}/share/` because it is an act on a post.
    Accepting and rejecting live here because they are acts on the queue.
    """

    queryset = PostShare.objects.select_related(
        'post', 'post__forum', 'post__forum__bubble', 'post__author', 'bubble', 'requested_by',
    )
    serializer_class = PostShareSerializer
    permission_classes = (permissions.IsAuthenticated,)
    filterset_fields = ('status', 'bubble', 'post')

    def get_queryset(self):
        """Shares you moderate, plus the ones you asked for yourself."""
        qs = super().get_queryset()
        moderated = moderated_bubble_ids(self.request.user)
        if moderated is None:
            return qs
        return qs.filter(Q(bubble_id__in=moderated) | Q(requested_by=self.request.user))

    def _review(self, request, new_status):
        share = self.get_object()
        if not has_at_least(request.user, share.bubble, PermissionLevel.MOD):
            self.permission_denied(
                request, message='Only moderators of the receiving bubble may review a share.',
            )
        share.status = new_status
        share.reviewed_by = request.user
        share.reviewed_at = timezone.now()
        share.save(update_fields=['status', 'reviewed_by', 'reviewed_at'])
        return Response(PostShareSerializer(share, context={'request': request}).data)

    @action(detail=True, methods=['post'])
    def accept(self, request, pk=None):
        return self._review(request, PostShare.Status.ACCEPTED)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        return self._review(request, PostShare.Status.REJECTED)
