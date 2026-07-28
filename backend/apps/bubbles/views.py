from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import (
    PERMISSION_RANK,
    Bubble,
    BubbleJoinRequest,
    BubbleMembership,
    PermissionLevel,
)
from .permissions import (
    IsBubbleOwner,
    IsStaffRole,
    has_at_least,
    user_level_on,
)
from .serializers import (
    BubbleJoinRequestSerializer,
    BubbleMembershipSerializer,
    BubbleSerializer,
    BubbleTreeSerializer,
    MyBubbleSerializer,
)


class BubbleViewSet(viewsets.ModelViewSet):
    queryset = Bubble.objects.all()
    serializer_class = BubbleSerializer
    filterset_fields = ('bubble_type', 'parent', 'is_archived')
    search_fields = ('name', 'slug', 'description')
    ordering_fields = ('name', 'created_at')

    def get_permissions(self):
        if self.action == 'create':
            return [permissions.IsAuthenticated(), IsStaffRole()]
        if self.action in ('update', 'partial_update', 'destroy'):
            return [permissions.IsAuthenticated(), IsBubbleOwner()]
        return [permissions.IsAuthenticated()]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=['get'])
    def tree(self, request, pk=None):
        bubble = self.get_object()
        return Response(BubbleTreeSerializer(bubble, context={'request': request}).data)

    @action(detail=False, methods=['get'])
    def roots(self, request):
        roots = Bubble.objects.filter(parent__isnull=True)
        return Response(BubbleSerializer(roots, many=True, context={'request': request}).data)

    @action(detail=False, methods=['get'], url_path='my')
    def my(self, request):
        """Bubbles the user holds a direct membership on, nearest the leaves first.

        Deliberately direct memberships only, not inherited ones: a Staff user
        inherits Root on every bubble on campus, and a sidebar listing all of
        them is useless. What the user wants here is the handful of bubbles
        they were actually added to.
        """
        qs = (
            Bubble.objects.filter(memberships__user=request.user, is_archived=False)
            .distinct()
            .order_by('-level', 'name')
        )
        return Response(MyBubbleSerializer(qs, many=True, context={'request': request}).data)

    @action(detail=True, methods=['get'])
    def my_level(self, request, pk=None):
        bubble = self.get_object()
        return Response({'level': user_level_on(request.user, bubble)})

    @action(detail=True, methods=['get', 'post'], url_path='memberships')
    def memberships(self, request, pk=None):
        bubble = self.get_object()
        if request.method == 'GET':
            # You may only see who is in a bubble you actually belong to (or one
            # beneath it). Note this is stricter than content visibility, which
            # also reaches upward: a campus notice is addressed to you, but the
            # campus roster is not, and letting anyone read it would expose a
            # directory of every student on campus.
            if not has_at_least(request.user, bubble, PermissionLevel.MEMBER):
                return Response(
                    {'detail': 'You must be a member of this bubble to see who is in it.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
            # Everyone in this bubble or beneath it, matching members_count.
            # A student sits on their section, so a programme roster built from
            # direct rows alone would come back almost empty.
            qs = BubbleMembership.objects.filter(
                bubble__tree_id=bubble.tree_id,
                bubble__lft__gte=bubble.lft,
                bubble__rght__lte=bubble.rght,
            ).select_related('user', 'bubble')

            # One row per person, keeping the strongest level they hold anywhere
            # in the subtree, so a teacher reads as Teacher and not as Member of
            # some subject underneath.
            best: dict[int, BubbleMembership] = {}
            for m in qs:
                held = best.get(m.user_id)
                if held is None or PERMISSION_RANK[m.level] > PERMISSION_RANK[held.level]:
                    best[m.user_id] = m
            members = sorted(
                best.values(),
                key=lambda m: (-PERMISSION_RANK[m.level], m.user.first_name, m.user.username),
            )
            return Response(BubbleMembershipSerializer(members, many=True).data)

        if not has_at_least(request.user, bubble, PermissionLevel.OWNER):
            return Response(
                {'detail': 'Only owners can grant memberships on this bubble.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = BubbleMembershipSerializer(data={**request.data, 'bubble': bubble.id})
        serializer.is_valid(raise_exception=True)
        serializer.save(granted_by=request.user, bubble=bubble)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class BubbleMembershipViewSet(viewsets.ModelViewSet):
    queryset = BubbleMembership.objects.select_related('bubble', 'user').all()
    serializer_class = BubbleMembershipSerializer
    permission_classes = (permissions.IsAuthenticated, IsBubbleOwner)
    filterset_fields = ('bubble', 'user', 'level')

    def perform_create(self, serializer):
        serializer.save(granted_by=self.request.user)


class BubbleJoinRequestViewSet(viewsets.ModelViewSet):
    queryset = BubbleJoinRequest.objects.select_related('bubble', 'user').all()
    serializer_class = BubbleJoinRequestSerializer
    permission_classes = (permissions.IsAuthenticated,)
    filterset_fields = ('bubble', 'status')

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.is_superuser:
            return qs
        return (qs.filter(user=user) | qs.filter(
            bubble__memberships__user=user,
            bubble__memberships__level__in=[PermissionLevel.MOD, PermissionLevel.OWNER, PermissionLevel.ROOT],
        )).distinct()

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def _decide(self, request, pk, new_status):
        join_req = get_object_or_404(BubbleJoinRequest, pk=pk)
        if not has_at_least(request.user, join_req.bubble, PermissionLevel.MOD):
            return Response(
                {'detail': 'Only moderators may decide join requests.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        join_req.status = new_status
        join_req.reviewed_by = request.user
        join_req.reviewed_at = timezone.now()
        join_req.save(update_fields=['status', 'reviewed_by', 'reviewed_at'])
        if new_status == BubbleJoinRequest.Status.APPROVED:
            BubbleMembership.objects.get_or_create(
                bubble=join_req.bubble, user=join_req.user,
                defaults={'level': PermissionLevel.MEMBER, 'granted_by': request.user},
            )
        return Response(BubbleJoinRequestSerializer(join_req).data)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        return self._decide(request, pk, BubbleJoinRequest.Status.APPROVED)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        return self._decide(request, pk, BubbleJoinRequest.Status.REJECTED)
