from django.contrib.auth import get_user_model
from rest_framework import filters, generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .serializers import ChangePasswordSerializer, PublicUserSerializer, UserSerializer

User = get_user_model()


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = (permissions.IsAuthenticated,)

    def get_object(self):
        return self.request.user


class UserViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = User.objects.all().order_by('username')
    # Other people's records never carry an email address.
    serializer_class = PublicUserSerializer
    permission_classes = (permissions.IsAuthenticated,)
    filter_backends = (filters.SearchFilter, filters.OrderingFilter)
    # Email is deliberately not searchable: it would let anyone confirm whether
    # a given address belongs to a campus account.
    search_fields = ('username', 'first_name', 'last_name')
    ordering_fields = ('username', 'date_joined')

    @action(detail=False, methods=['post'], url_path='change-password')
    def change_password(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        if not user.check_password(serializer.validated_data['old_password']):
            return Response(
                {'old_password': 'Incorrect password.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password'])
        return Response({'detail': 'Password updated.'})

    @action(detail=True, methods=['get'])
    def contributions(self, request, pk=None):
        """Lightweight contribution summary for a user profile."""
        from apps.forums.models import Comment, Post
        user = self.get_object()
        return Response({
            'posts': Post.objects.filter(author=user).count(),
            'comments': Comment.objects.filter(author=user).count(),
        })
