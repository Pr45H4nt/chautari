from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
    TokenVerifyView,
)

from .views import MeView, UserViewSet

router = DefaultRouter()
router.register(r'users', UserViewSet, basename='user')

# Public registration is intentionally disabled: accounts are provisioned
# by Staff via Django admin (/admin/).
urlpatterns = [
    path('auth/login/', TokenObtainPairView.as_view(), name='login'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token-refresh'),
    path('auth/verify/', TokenVerifyView.as_view(), name='token-verify'),
    path('auth/me/', MeView.as_view(), name='me'),
    path('', include(router.urls)),
]
