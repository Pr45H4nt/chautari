"""Helpers + DRF permission classes for the bubble hierarchy.

The CHAUTARI permission model is inheritance-based: a user that has level X
on a bubble has at least level X on every descendant bubble. Staff (the
custom-user role) is treated as Root globally.
"""

from __future__ import annotations

import operator
from functools import reduce

from django.db.models import Q
from rest_framework import permissions

from apps.accounts.models import Role

from .models import Bubble, BubbleMembership, PERMISSION_RANK, PermissionLevel


def visible_bubble_ids(user) -> set[int] | None:
    """Bubble ids whose *content* `user` may read. `None` means unrestricted.

    Visibility runs in both directions from every bubble the user belongs to,
    and the two directions exist for different reasons:

    * **Descendants**: permissions inherit downward, so a Member of Section A
      is already a Member of every subject beneath it.
    * **Ancestors**: a notice posted on the campus or the programme is a
      broadcast *addressed to* everyone underneath it. Without this, a
      campus-wide notice would reach nobody, which defeats the hierarchy.

    Siblings are excluded, which is the point: Section A cannot read Section B.

    Two queries regardless of how many bubbles the user belongs to.
    """
    if not user.is_authenticated:
        return set()
    # Staff administer the whole campus: same escape hatch as user_level_on().
    if user.is_superuser or getattr(user, 'role', None) == Role.STAFF:
        return None

    mine = list(
        Bubble.objects.filter(memberships__user=user)
        .values_list('id', 'tree_id', 'lft', 'rght')
    )
    if not mine:
        return set()

    ids = {row[0] for row in mine}
    # MPTT stores a nested-set interval per node, so ancestors and descendants
    # are plain range comparisons: no recursion, one extra query for all of them.
    clauses = []
    for _id, tree_id, lft, rght in mine:
        clauses.append(Q(tree_id=tree_id, lft__lt=lft, rght__gt=rght))  # ancestors
        clauses.append(Q(tree_id=tree_id, lft__gt=lft, rght__lt=rght))  # descendants
    ids |= set(
        Bubble.objects.filter(reduce(operator.or_, clauses)).values_list('id', flat=True)
    )
    return ids


def moderated_bubble_ids(user) -> set[int] | None:
    """Bubble ids where `user` is Mod or above. `None` means unrestricted.

    The mirror image of visible_bubble_ids: authority runs *downward only*.
    Being a moderator of Section A says nothing about the programme above it,
    so ancestors are deliberately absent here even though they are present
    there. Two queries, same nested-set trick.
    """
    if not user.is_authenticated:
        return set()
    if user.is_superuser or getattr(user, 'role', None) == Role.STAFF:
        return None

    mine = list(
        Bubble.objects.filter(
            memberships__user=user,
            memberships__level__in=(PermissionLevel.MOD, PermissionLevel.OWNER, PermissionLevel.ROOT),
        ).values_list('id', 'tree_id', 'lft', 'rght')
    )
    if not mine:
        return set()

    ids = {row[0] for row in mine}
    clauses = [
        Q(tree_id=tree_id, lft__gt=lft, rght__lt=rght)  # descendants only
        for _id, tree_id, lft, rght in mine
    ]
    ids |= set(
        Bubble.objects.filter(reduce(operator.or_, clauses)).values_list('id', flat=True)
    )
    return ids


def _highest_inherited_rank(user, bubble: Bubble) -> int:
    """Return the highest PERMISSION_RANK the user has on `bubble` or any ancestor."""
    ancestor_ids = list(bubble.get_ancestors(include_self=True).values_list('id', flat=True))
    levels = BubbleMembership.objects.filter(
        user=user, bubble_id__in=ancestor_ids,
    ).values_list('level', flat=True)
    if not levels:
        return -1
    return max(PERMISSION_RANK[lvl] for lvl in levels)


def user_level_on(user, bubble: Bubble) -> str | None:
    """Return the effective PermissionLevel for `user` on `bubble`, or None."""
    if not user.is_authenticated:
        return None
    if user.is_superuser or getattr(user, 'role', None) == Role.STAFF:
        return PermissionLevel.ROOT
    rank = _highest_inherited_rank(user, bubble)
    if rank < 0:
        return None
    for level, value in PERMISSION_RANK.items():
        if value == rank:
            return level
    return None


def has_at_least(user, bubble: Bubble, level: str) -> bool:
    """True if `user` has effective `level` or higher on `bubble`."""
    if not user.is_authenticated:
        return False
    if user.is_superuser or getattr(user, 'role', None) == Role.STAFF:
        return True
    needed = PERMISSION_RANK[level]
    return _highest_inherited_rank(user, bubble) >= needed


class IsBubbleModerator(permissions.BasePermission):
    """Object-level: caller must be Mod+ on the bubble (or an ancestor)."""

    message = 'You must be a moderator of this bubble.'

    def has_object_permission(self, request, view, obj):
        bubble = obj if isinstance(obj, Bubble) else getattr(obj, 'bubble', None)
        if bubble is None:
            return False
        if request.method in permissions.SAFE_METHODS:
            return True
        return has_at_least(request.user, bubble, PermissionLevel.MOD)


class IsBubbleOwner(permissions.BasePermission):
    message = 'You must be an owner of this bubble.'

    def has_object_permission(self, request, view, obj):
        bubble = obj if isinstance(obj, Bubble) else getattr(obj, 'bubble', None)
        if bubble is None:
            return False
        if request.method in permissions.SAFE_METHODS:
            return True
        return has_at_least(request.user, bubble, PermissionLevel.OWNER)


class IsStaffRole(permissions.BasePermission):
    """Only the Staff (Root) role may proceed."""

    message = 'Only Staff (Root) may perform this action.'

    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and (u.is_superuser or getattr(u, 'role', None) == Role.STAFF))
