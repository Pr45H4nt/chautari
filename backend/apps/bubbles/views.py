from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import Bubble, BubbleJoinRequest, BubbleMembership, PermissionLevel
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

    @action(detail=True, methods=['get'])
    def my_level(self, request, pk=None):
        bubble = self.get_object()
        return Response({'level': user_level_on(request.user, bubble)})

    @action(detail=True, methods=['get', 'post'], url_path='memberships')
    def memberships(self, request, pk=None):
        bubble = self.get_object()
        if request.method == 'GET':
            qs = BubbleMembership.objects.filter(bubble=bubble).select_related('user')
            return Response(BubbleMembershipSerializer(qs, many=True).data)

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
