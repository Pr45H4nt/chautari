from django.contrib import admin

from .models import (
    Comment,
    Forum,
    PollOption,
    PollVote,
    Post,
    PostRead,
    PostShare,
    Report,
    Vote,
)

admin.site.register(Forum)
admin.site.register(Post)
admin.site.register(Comment)
admin.site.register(Vote)
admin.site.register(PollOption)
admin.site.register(PollVote)
admin.site.register(PostRead)


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    list_display = ('id', 'reporter', 'reason', 'status', 'created_at')
    list_filter = ('status', 'reason')


@admin.register(PostShare)
class PostShareAdmin(admin.ModelAdmin):
    list_display = ('id', 'post', 'bubble', 'status', 'requested_by', 'created_at')
    list_filter = ('status',)
