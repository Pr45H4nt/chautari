from django.contrib import admin
from mptt.admin import MPTTModelAdmin

from .models import Bubble, BubbleJoinRequest, BubbleMembership


@admin.register(Bubble)
class BubbleAdmin(MPTTModelAdmin):
    list_display = ('name', 'bubble_type', 'parent', 'is_archived')
    list_filter = ('bubble_type', 'is_archived')
    search_fields = ('name', 'slug')


@admin.register(BubbleMembership)
class BubbleMembershipAdmin(admin.ModelAdmin):
    list_display = ('user', 'bubble', 'level', 'created_at')
    list_filter = ('level',)


@admin.register(BubbleJoinRequest)
class BubbleJoinRequestAdmin(admin.ModelAdmin):
    list_display = ('user', 'bubble', 'status', 'created_at')
    list_filter = ('status',)
