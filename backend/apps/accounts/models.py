from django.contrib.auth.models import AbstractUser
from django.db import models


class Role(models.TextChoices):
    STAFF = 'staff', 'Staff'
    TEACHER = 'teacher', 'Teacher'
    CR = 'cr', 'Class Representative'
    STUDENT = 'student', 'Student'


class User(AbstractUser):
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.STUDENT)
    bio = models.TextField(blank=True)
    avatar = models.ImageField(upload_to='avatars/', blank=True, null=True)
    institution = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f'{self.username} ({self.get_role_display()})'

    @property
    def is_staff_role(self) -> bool:
        return self.role == Role.STAFF

    def save(self, *args, **kwargs):
        # Any Django superuser is also a CHAUTARI Staff. Keeps `createsuperuser`
        # one-shot and prevents drift between is_superuser and role.
        if self.is_superuser and self.role != Role.STAFF:
            self.role = Role.STAFF
        super().save(*args, **kwargs)
