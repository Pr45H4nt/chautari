from rest_framework import serializers

from apps.accounts.serializers import PublicUserSerializer

from .models import DirectMessage, DirectThread, Room, RoomMembership, RoomMessage


class RoomSerializer(serializers.ModelSerializer):
    members_count = serializers.SerializerMethodField()
    is_member = serializers.SerializerMethodField()
    bubble_name = serializers.CharField(source='bubble.name', read_only=True, default=None)
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = Room
        fields = (
            'id', 'name', 'description', 'bubble', 'bubble_name', 'is_private',
            'created_by', 'members_count', 'is_member', 'last_message', 'created_at',
        )
        read_only_fields = ('id', 'created_by', 'created_at')

    def get_last_message(self, obj: Room):
        """Preview line for the room list: sender and body, nothing else."""
        msg = obj.messages.order_by('-created_at').first()
        if msg is None:
            return None
        return {
            'body': '' if msg.is_deleted else msg.body,
            'is_deleted': msg.is_deleted,
            'sender_name': msg.sender.get_short_name() or msg.sender.username if msg.sender else None,
            'sender': msg.sender_id,
            'created_at': msg.created_at,
        }

    def get_members_count(self, obj: Room) -> int:
        return obj.members.count()

    def get_is_member(self, obj: Room) -> bool:
        request = self.context.get('request')
        return bool(request and request.user.is_authenticated and obj.members.filter(pk=request.user.pk).exists())


class RoomMembershipSerializer(serializers.ModelSerializer):
    user_detail = PublicUserSerializer(source='user', read_only=True)

    class Meta:
        model = RoomMembership
        fields = ('id', 'room', 'user', 'user_detail', 'role', 'joined_at')
        read_only_fields = ('id', 'joined_at')


class RoomMessageSerializer(serializers.ModelSerializer):
    sender_detail = PublicUserSerializer(source='sender', read_only=True)

    class Meta:
        model = RoomMessage
        fields = ('id', 'room', 'sender', 'sender_detail', 'body', 'is_deleted', 'created_at', 'edited_at')
        read_only_fields = ('id', 'sender', 'is_deleted', 'created_at', 'edited_at')


class DirectThreadSerializer(serializers.ModelSerializer):
    user_a_detail = PublicUserSerializer(source='user_a', read_only=True)
    user_b_detail = PublicUserSerializer(source='user_b', read_only=True)
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = DirectThread
        fields = ('id', 'user_a', 'user_b', 'user_a_detail', 'user_b_detail', 'last_message', 'created_at')
        read_only_fields = ('id', 'created_at')

    def get_last_message(self, obj: DirectThread):
        msg = obj.messages.order_by('-created_at').first()
        return DirectMessageSerializer(msg).data if msg else None


class DirectMessageSerializer(serializers.ModelSerializer):
    sender_detail = PublicUserSerializer(source='sender', read_only=True)

    class Meta:
        model = DirectMessage
        fields = ('id', 'thread', 'sender', 'sender_detail', 'body', 'is_read', 'created_at')
        read_only_fields = ('id', 'sender', 'is_read', 'created_at')
