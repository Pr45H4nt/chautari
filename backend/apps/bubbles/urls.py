from rest_framework.routers import DefaultRouter

from .views import BubbleJoinRequestViewSet, BubbleMembershipViewSet, BubbleViewSet

router = DefaultRouter()
router.register(r'bubbles', BubbleViewSet, basename='bubble')
router.register(r'memberships', BubbleMembershipViewSet, basename='bubble-membership')
router.register(r'join-requests', BubbleJoinRequestViewSet, basename='bubble-join-request')

urlpatterns = router.urls
