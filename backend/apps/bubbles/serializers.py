from rest_framework import serializers

from apps.accounts.serializers import UserSerializer

from .models import Bubble, BubbleJoinRequest, BubbleMembership


class BubbleSerializer(serializers.ModelSerializer):
    children_count = serializers.SerializerMethodField()
    path = serializers.SerializerMethodField()

    class Meta:
        model = Bubble
        fields = (
            'id', 'name', 'slug', 'description', 'bubble_type',
            'parent', 'children_count', 'path', 'is_archived',
            'created_by', 'created_at', 'updated_at',
        )
        read_only_fields = ('id', 'created_by', 'created_at', 'updated_at')

    def get_children_count(self, obj: Bubble) -> int:
        return obj.get_children().count()

    def get_path(self, obj: Bubble):
        return [
            {'id': b.id, 'name': b.name, 'slug': b.slug, 'bubble_type': b.bubble_type}
            for b in obj.get_ancestors(include_self=True)
        ]


class BubbleTreeSerializer(serializers.ModelSerializer):
    """Serializes a bubble and its descendants as a nested tree."""

    children = serializers.SerializerMethodField()

    class Meta:
        model = Bubble
        fields = ('id', 'name', 'slug', 'bubble_type', 'children')

    def get_children(self, obj: Bubble):
        return BubbleTreeSerializer(obj.get_children(), many=True, context=self.context).data


class BubbleMembershipSerializer(serializers.ModelSerializer):
    user_detail = UserSerializer(source='user', read_only=True)

    class Meta:
        model = BubbleMembership
        fields = ('id', 'bubble', 'user', 'user_detail', 'level', 'granted_by', 'created_at')
        read_only_fields = ('id', 'granted_by', 'created_at')


class BubbleJoinRequestSerializer(serializers.ModelSerializer):
    user_detail = UserSerializer(source='user', read_only=True)

    class Meta:
        model = BubbleJoinRequest
        fields = (
            'id', 'bubble', 'user', 'user_detail', 'message', 'status',
            'reviewed_by', 'created_at', 'reviewed_at',
        )
        read_only_fields = ('id', 'user', 'status', 'reviewed_by', 'created_at', 'reviewed_at')
