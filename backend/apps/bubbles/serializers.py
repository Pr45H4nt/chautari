from rest_framework import serializers

from apps.accounts.serializers import PublicUserSerializer

from .models import Bubble, BubbleJoinRequest, BubbleMembership


class BubbleSerializer(serializers.ModelSerializer):
    children_count = serializers.SerializerMethodField()
    members_count = serializers.SerializerMethodField()
    path = serializers.SerializerMethodField()
    can_read = serializers.SerializerMethodField()

    class Meta:
        model = Bubble
        fields = (
            'id', 'name', 'slug', 'description', 'bubble_type',
            'parent', 'children_count', 'members_count', 'path', 'is_archived',
            'can_read', 'created_by', 'created_at', 'updated_at',
        )
        read_only_fields = ('id', 'created_by', 'created_at', 'updated_at')

    def _visible_ids(self):
        """Computed once per response, not once per row.

        `many=True` reuses one serializer instance across every row, so caching
        here keeps a 70-bubble tree at two queries instead of a hundred and
        forty.
        """
        if not hasattr(self, '_visible_cache'):
            from .permissions import visible_bubble_ids

            request = self.context.get('request')
            user = getattr(request, 'user', None)
            self._visible_cache = visible_bubble_ids(user) if user is not None else set()
        return self._visible_cache

    def get_can_read(self, obj: Bubble) -> bool:
        """Whether the viewer may read this bubble's forums and posts.

        Wider than membership and narrower than the whole campus: it includes
        the ancestors above you, because a notice on the programme is addressed
        to everyone underneath it. The bubble page needs this to tell a
        readable-but-not-mine bubble apart from a closed one - they look
        identical if you only look at `level`, which inherits downward only.
        """
        visible = self._visible_ids()
        return visible is None or obj.id in visible

    def get_children_count(self, obj: Bubble) -> int:
        return obj.get_children().count()

    def get_members_count(self, obj: Bubble) -> int:
        """Distinct people in this bubble *or anything beneath it*.

        Counting only direct membership rows would report the campus as having
        one member, because students are attached to their section, not to the
        campus. The number people actually want is the reach: how many humans a
        post here would land in front of.

        The subtree is an MPTT interval, so this is one range query with no
        recursion. Aggregate only: seeing how big a bubble is never implies
        being allowed to see who is in it.
        """
        return (
            BubbleMembership.objects.filter(
                bubble__tree_id=obj.tree_id,
                bubble__lft__gte=obj.lft,
                bubble__rght__lte=obj.rght,
            )
            .values('user_id')
            .distinct()
            .count()
        )

    def get_path(self, obj: Bubble):
        return [
            {'id': b.id, 'name': b.name, 'slug': b.slug, 'bubble_type': b.bubble_type}
            for b in obj.get_ancestors(include_self=True)
        ]


class MyBubbleSerializer(BubbleSerializer):
    """A bubble plus the effective level the requesting user holds on it.

    `level` is the *effective* level, so a bubble the user only reaches by
    inheritance (Owner on the program → Owner on its subjects) reports the
    inherited level rather than None.
    """

    level = serializers.SerializerMethodField()

    class Meta(BubbleSerializer.Meta):
        fields = BubbleSerializer.Meta.fields + ('level',)

    def get_level(self, obj: Bubble):
        request = self.context.get('request')
        if request is None:
            return None
        from .permissions import user_level_on

        return user_level_on(request.user, obj)


class BubbleTreeSerializer(serializers.ModelSerializer):
    """Serializes a bubble and its descendants as a nested tree."""

    children = serializers.SerializerMethodField()

    class Meta:
        model = Bubble
        fields = ('id', 'name', 'slug', 'bubble_type', 'children')

    def get_children(self, obj: Bubble):
        return BubbleTreeSerializer(obj.get_children(), many=True, context=self.context).data


class BubbleMembershipSerializer(serializers.ModelSerializer):
    user_detail = PublicUserSerializer(source='user', read_only=True)

    class Meta:
        model = BubbleMembership
        fields = ('id', 'bubble', 'user', 'user_detail', 'level', 'granted_by', 'created_at')
        read_only_fields = ('id', 'granted_by', 'created_at')


class BubbleJoinRequestSerializer(serializers.ModelSerializer):
    user_detail = PublicUserSerializer(source='user', read_only=True)

    class Meta:
        model = BubbleJoinRequest
        fields = (
            'id', 'bubble', 'user', 'user_detail', 'message', 'status',
            'reviewed_by', 'created_at', 'reviewed_at',
        )
        read_only_fields = ('id', 'user', 'status', 'reviewed_by', 'created_at', 'reviewed_at')
