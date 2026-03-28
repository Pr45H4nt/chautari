from django.conf import settings
from django.db import models

from apps.bubbles.models import Bubble


class Room(models.Model):
    """A multi-user chat room. Optionally scoped to a bubble."""

    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    bubble = models.ForeignKey(
        Bubble, null=True, blank=True, on_delete=models.SET_NULL, related_name='rooms',
    )
    is_private = models.BooleanField(default=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True,
        related_name='created_rooms',
    )
    members = models.ManyToManyField(
        settings.AUTH_USER_MODEL, through='RoomMembership', related_name='rooms',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('-created_at',)

    def __str__(self) -> str:
        return self.name


class RoomMembership(models.Model):
    class Role(models.TextChoices):
        OWNER = 'owner', 'Owner'
        MEMBER = 'member', 'Member'

    room = models.ForeignKey(Room, on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.MEMBER)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = (('room', 'user'),)


class RoomMessage(models.Model):
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True,
        related_name='room_messages',
    )
    body = models.TextField()
    is_deleted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ('created_at',)


class DirectThread(models.Model):
    """A 1:1 conversation between two users."""

    user_a = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='dm_threads_as_a',
    )
    user_b = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='dm_threads_as_b',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = (('user_a', 'user_b'),)

    @classmethod
    def between(cls, u1, u2) -> 'DirectThread':
        a, b = sorted([u1, u2], key=lambda u: u.id)
        thread, _ = cls.objects.get_or_create(user_a=a, user_b=b)
        return thread


class DirectMessage(models.Model):
    thread = models.ForeignKey(DirectThread, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='sent_dms',
    )
    body = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ('created_at',)
