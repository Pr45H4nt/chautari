from rest_framework.routers import DefaultRouter

from .views import (
    CommentViewSet,
    ForumViewSet,
    PostShareViewSet,
    PostViewSet,
    ReportViewSet,
)

router = DefaultRouter()
router.register(r'forums', ForumViewSet, basename='forum')
router.register(r'posts', PostViewSet, basename='post')
router.register(r'comments', CommentViewSet, basename='comment')
router.register(r'reports', ReportViewSet, basename='report')
router.register(r'post-shares', PostShareViewSet, basename='postshare')

urlpatterns = router.urls
