from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    """The full record, including email. Only ever used for your own account."""

    class Meta:
        model = User
        fields = (
            'id', 'username', 'email', 'first_name', 'last_name',
            'role', 'bio', 'avatar', 'institution',
            'date_joined', 'created_at', 'updated_at',
        )
        read_only_fields = ('id', 'date_joined', 'created_at', 'updated_at', 'role')


class PublicUserSerializer(serializers.ModelSerializer):
    """Somebody else, as seen by you: no email address.

    Used for every nested `*_detail` field (post authors, comment authors,
    members, message senders) and for user search. Email is personal data and
    a spam vector; nothing in the UI needs it, so it never leaves the server
    except on your own record via /auth/me/.
    """

    class Meta:
        model = User
        fields = (
            'id', 'username', 'first_name', 'last_name',
            'role', 'bio', 'avatar', 'institution', 'date_joined',
        )
        read_only_fields = fields


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, validators=[validate_password])
