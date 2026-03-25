from django.contrib import admin

from .models import Comment, Forum, PollOption, PollVote, Post, Vote

admin.site.register(Forum)
admin.site.register(Post)
admin.site.register(Comment)
admin.site.register(Vote)
admin.site.register(PollOption)
admin.site.register(PollVote)
