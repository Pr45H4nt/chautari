from django.contrib.auth import get_user_model
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import DirectMessage, DirectThread, Room, RoomMembership, RoomMessage
from .serializers import (
    DirectMessageSerializer,
    DirectThreadSerializer,
    RoomMembershipSerializer,
    RoomMessageSerializer,
    RoomSerializer,
)

User = get_user_model()


class RoomViewSet(viewsets.ModelViewSet):
    queryset = Room.objects.all()
    serializer_class = RoomSerializer
    permission_classes = (permissions.IsAuthenticated,)
    filterset_fields = ('bubble', 'is_private')
    search_fields = ('name', 'description')

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        # Public rooms are listable; private rooms only if you're a member.
        return qs.filter(Q(is_private=False) | Q(members=user)).distinct()

    def perform_create(self, serializer):
        room = serializer.save(created_by=self.request.user)
        RoomMembership.objects.create(room=room, user=self.request.user, role=RoomMembership.Role.OWNER)

    @action(detail=True, methods=['post'])
    def join(self, request, pk=None):
        room = self.get_object()
        if room.is_private:
            return Response(
                {'detail': 'Private room — invitation required.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        membership, _ = RoomMembership.objects.get_or_create(room=room, user=request.user)
        return Response(RoomMembershipSerializer(membership).data)

    @action(detail=True, methods=['post'])
    def leave(self, request, pk=None):
        room = self.get_object()
        RoomMembership.objects.filter(room=room, user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['get', 'post'])
    def messages(self, request, pk=None):
        room = self.get_object()
        if not room.members.filter(pk=request.user.pk).exists():
            return Response(
                {'detail': 'You are not a member of this room.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        if request.method == 'GET':
            qs = room.messages.select_related('sender').order_by('-created_at')[:200]
            return Response(RoomMessageSerializer(reversed(list(qs)), many=True).data)
        serializer = RoomMessageSerializer(data={**request.data, 'room': room.id})
        serializer.is_valid(raise_exception=True)
        serializer.save(sender=request.user, room=room)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class DirectThreadViewSet(viewsets.ModelViewSet):
    queryset = DirectThread.objects.all()
    serializer_class = DirectThreadSerializer
    permission_classes = (permissions.IsAuthenticated,)
    http_method_names = ('get', 'post', 'delete', 'head', 'options')

    def get_queryset(self):
        user = self.request.user
        return super().get_queryset().filter(Q(user_a=user) | Q(user_b=user))

    def create(self, request, *args, **kwargs):
        peer_id = request.data.get('peer')
        if not peer_id:
            return Response({'peer': 'Required.'}, status=status.HTTP_400_BAD_REQUEST)
        peer = get_object_or_404(User, pk=peer_id)
        if peer.id == request.user.id:
            return Response({'detail': 'Cannot DM yourself.'}, status=status.HTTP_400_BAD_REQUEST)
        thread = DirectThread.between(request.user, peer)
        return Response(DirectThreadSerializer(thread).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get', 'post'])
    def messages(self, request, pk=None):
        thread = self.get_object()
        if request.method == 'GET':
            qs = thread.messages.select_related('sender').order_by('-created_at')[:200]
            return Response(DirectMessageSerializer(reversed(list(qs)), many=True).data)
        serializer = DirectMessageSerializer(data={**request.data, 'thread': thread.id})
        serializer.is_valid(raise_exception=True)
        serializer.save(sender=request.user, thread=thread)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='read')
    def mark_read(self, request, pk=None):
        thread = self.get_object()
        DirectMessage.objects.filter(thread=thread, is_read=False).exclude(sender=request.user).update(is_read=True)
        return Response({'detail': 'Marked read.'})
