from django.conf import settings
from django.db import models
from mptt.models import MPTTModel, TreeForeignKey


class BubbleType(models.TextChoices):
    CAMPUS = 'campus', 'Campus'
    PROGRAM = 'program', 'Program'
    SEMESTER = 'semester', 'Semester'
    SECTION = 'section', 'Section'
    SUBJECT = 'subject', 'Subject'
    OTHER = 'other', 'Other'


class PermissionLevel(models.TextChoices):
    ROOT = 'root', 'Root'
    OWNER = 'owner', 'Owner'
    MOD = 'mod', 'Moderator'
    MEMBER = 'member', 'Member'


PERMISSION_RANK = {
    PermissionLevel.MEMBER: 0,
    PermissionLevel.MOD: 1,
    PermissionLevel.OWNER: 2,
    PermissionLevel.ROOT: 3,
}


class Bubble(MPTTModel):
    """A node in the institutional hierarchy (campus → program → semester → ...)."""

    name = models.CharField(max_length=255)
    slug = models.SlugField(max_length=255)
    description = models.TextField(blank=True)
    bubble_type = models.CharField(max_length=16, choices=BubbleType.choices, default=BubbleType.OTHER)
    parent = TreeForeignKey(
        'self', null=True, blank=True, related_name='children',
        on_delete=models.CASCADE, db_index=True,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='created_bubbles',
    )
    is_archived = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class MPTTMeta:
        order_insertion_by = ('name',)

    class Meta:
        unique_together = (('parent', 'slug'),)
        ordering = ('tree_id', 'lft')

    def __str__(self) -> str:
        return f'{self.name} [{self.get_bubble_type_display()}]'


class BubbleMembership(models.Model):
    """A user's permission level on a specific bubble.

    Permissions are inherited downward via the MPTT ancestor lookup. A user
    that has Owner on a Program implicitly gets Owner on every Semester /
    Section / Subject under it.
    """

    bubble = models.ForeignKey(Bubble, on_delete=models.CASCADE, related_name='memberships')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='bubble_memberships',
    )
    level = models.CharField(max_length=16, choices=PermissionLevel.choices, default=PermissionLevel.MEMBER)
    granted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='granted_memberships',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = (('bubble', 'user'),)
        ordering = ('-created_at',)

    def __str__(self) -> str:
        return f'{self.user} @ {self.bubble} ({self.level})'


class BubbleJoinRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'

    bubble = models.ForeignKey(Bubble, on_delete=models.CASCADE, related_name='join_requests')
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='join_requests',
    )
    message = models.TextField(blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='reviewed_requests',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ('-created_at',)
