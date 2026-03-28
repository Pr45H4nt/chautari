from django.contrib import admin

from .models import DirectMessage, DirectThread, Room, RoomMembership, RoomMessage

admin.site.register(Room)
admin.site.register(RoomMembership)
admin.site.register(RoomMessage)
admin.site.register(DirectThread)
admin.site.register(DirectMessage)
