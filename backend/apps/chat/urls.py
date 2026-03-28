from rest_framework.routers import DefaultRouter

from .views import DirectThreadViewSet, RoomViewSet

router = DefaultRouter()
router.register(r'rooms', RoomViewSet, basename='room')
router.register(r'dms', DirectThreadViewSet, basename='direct-thread')

urlpatterns = router.urls
