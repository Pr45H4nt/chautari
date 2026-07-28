"""Tests for the bubble hierarchy and the permission rules built on it.

The tree below is shared with the forums tests via `TreeFixtureMixin`, because
almost every rule in CHAUTARI is a statement about *where* someone sits in it.

    Campus
    ├── CSIT (program)
    │   ├── Sem5
    │   │   ├── Section A ── DBMS (subject)
    │   │   └── Section B
    │   └── Sem8
    └── BBA (program)
"""

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APITestCase

from apps.accounts.models import Role

from .models import Bubble, BubbleMembership, BubbleType, PermissionLevel
from .permissions import (
    has_at_least,
    moderated_bubble_ids,
    user_level_on,
    visible_bubble_ids,
)

User = get_user_model()


class TreeFixtureMixin:
    """Builds the campus tree and a cast of users positioned around it."""

    @classmethod
    def build_tree(cls):
        cls.campus = Bubble.objects.create(
            name='Patan Campus', slug='patan', bubble_type=BubbleType.CAMPUS,
        )
        cls.csit = Bubble.objects.create(
            name='BSc CSIT', slug='csit', bubble_type=BubbleType.PROGRAM, parent=cls.campus,
        )
        cls.bba = Bubble.objects.create(
            name='BBA', slug='bba', bubble_type=BubbleType.PROGRAM, parent=cls.campus,
        )
        cls.sem5 = Bubble.objects.create(
            name='Semester 5', slug='sem5', bubble_type=BubbleType.SEMESTER, parent=cls.csit,
        )
        cls.sem8 = Bubble.objects.create(
            name='Semester 8', slug='sem8', bubble_type=BubbleType.SEMESTER, parent=cls.csit,
        )
        cls.sec_a = Bubble.objects.create(
            name='Section A', slug='sec-a', bubble_type=BubbleType.SECTION, parent=cls.sem5,
        )
        cls.sec_b = Bubble.objects.create(
            name='Section B', slug='sec-b', bubble_type=BubbleType.SECTION, parent=cls.sem5,
        )
        cls.dbms = Bubble.objects.create(
            name='DBMS', slug='dbms', bubble_type=BubbleType.SUBJECT, parent=cls.sec_a,
        )

    @classmethod
    def build_users(cls):
        def make(username, role=Role.STUDENT):
            return User.objects.create_user(
                username=username, password='pw-for-tests', role=role,
            )

        cls.staff = make('staff', Role.STAFF)
        cls.teacher = make('teacher', Role.TEACHER)  # Owner of the whole programme
        cls.cr_a = make('cr_a', Role.CR)             # Mod of Section A
        cls.cr_b = make('cr_b', Role.CR)             # Mod of Section B
        cls.alice = make('alice')                    # Member of Section A
        cls.dave = make('dave')                      # Member of Section A
        cls.bob = make('bob')                        # Member of Section B
        cls.eve = make('eve')                        # Member of BBA, another programme
        cls.nobody = make('nobody')                  # In no bubble at all

        grant = BubbleMembership.objects.create
        grant(bubble=cls.csit, user=cls.teacher, level=PermissionLevel.OWNER)
        grant(bubble=cls.sec_a, user=cls.cr_a, level=PermissionLevel.MOD)
        grant(bubble=cls.sec_b, user=cls.cr_b, level=PermissionLevel.MOD)
        grant(bubble=cls.sec_a, user=cls.alice, level=PermissionLevel.MEMBER)
        grant(bubble=cls.sec_a, user=cls.dave, level=PermissionLevel.MEMBER)
        grant(bubble=cls.sec_b, user=cls.bob, level=PermissionLevel.MEMBER)
        grant(bubble=cls.bba, user=cls.eve, level=PermissionLevel.MEMBER)

    @classmethod
    def setUpTestData(cls):
        cls.build_tree()
        cls.build_users()


class VisibilityTests(TreeFixtureMixin, TestCase):
    def test_member_sees_own_bubble_and_descendants(self):
        visible = visible_bubble_ids(self.alice)
        self.assertIn(self.sec_a.id, visible)
        self.assertIn(self.dbms.id, visible, 'subjects under my section are mine')

    def test_member_sees_ancestors_because_broadcasts_come_from_above(self):
        visible = visible_bubble_ids(self.alice)
        for bubble in (self.sem5, self.csit, self.campus):
            self.assertIn(bubble.id, visible, f'{bubble.name} broadcasts down to me')

    def test_siblings_are_invisible(self):
        """The whole point of the model: Section A cannot read Section B."""
        visible = visible_bubble_ids(self.alice)
        self.assertNotIn(self.sec_b.id, visible)
        self.assertNotIn(self.sem8.id, visible)
        self.assertNotIn(self.bba.id, visible)

    def test_staff_is_unrestricted(self):
        self.assertIsNone(visible_bubble_ids(self.staff))

    def test_user_with_no_membership_sees_nothing(self):
        self.assertEqual(visible_bubble_ids(self.nobody), set())

    def test_other_programme_does_not_leak(self):
        visible = visible_bubble_ids(self.eve)
        self.assertIn(self.campus.id, visible, 'campus is her ancestor too')
        self.assertNotIn(self.csit.id, visible)
        self.assertNotIn(self.sec_a.id, visible)


class InheritanceTests(TreeFixtureMixin, TestCase):
    def test_level_inherits_downward(self):
        """Owner of the programme is Owner of everything beneath it."""
        self.assertEqual(user_level_on(self.teacher, self.csit), PermissionLevel.OWNER)
        self.assertTrue(has_at_least(self.teacher, self.dbms, PermissionLevel.OWNER))

    def test_level_does_not_inherit_upward(self):
        self.assertIsNone(user_level_on(self.alice, self.campus))
        self.assertFalse(has_at_least(self.cr_a, self.sem5, PermissionLevel.MOD))

    def test_member_of_section_is_member_of_its_subjects(self):
        self.assertEqual(user_level_on(self.alice, self.dbms), PermissionLevel.MEMBER)

    def test_staff_is_root_everywhere(self):
        self.assertEqual(user_level_on(self.staff, self.dbms), PermissionLevel.ROOT)
        self.assertTrue(has_at_least(self.staff, self.campus, PermissionLevel.ROOT))

    def test_role_alone_grants_nothing(self):
        """CR and Teacher are labels; power comes from BubbleMembership.

        cr_b is a CR, but only of Section B, so Section A is closed to them.
        """
        self.assertIsNone(user_level_on(self.cr_b, self.sec_a))
        self.assertFalse(has_at_least(self.cr_b, self.sec_a, PermissionLevel.MEMBER))


class CanReadTests(TreeFixtureMixin, APITestCase):
    """`can_read` is what lets the bubble page tell three states apart.

    Membership alone cannot: `level` inherits downward only, so a programme
    above your section reports None exactly like a sibling section does, even
    though one broadcasts to you and the other is closed.
    """

    def can_read(self, user, bubble):
        self.client.force_authenticate(user=user)
        res = self.client.get(f'/api/v1/bubbles/{bubble.id}/')
        return res.json()['can_read']

    def test_own_bubble_is_readable(self):
        self.assertTrue(self.can_read(self.alice, self.sec_a))

    def test_ancestors_are_readable_without_membership(self):
        for bubble in (self.sem5, self.csit, self.campus):
            self.assertTrue(self.can_read(self.alice, bubble), f'{bubble.name} broadcasts to me')

    def test_descendants_are_readable(self):
        self.assertTrue(self.can_read(self.alice, self.dbms))

    def test_siblings_are_not_readable(self):
        self.assertFalse(self.can_read(self.alice, self.sec_b))
        self.assertFalse(self.can_read(self.alice, self.bba))

    def test_ancestor_is_readable_but_holds_no_level(self):
        """The exact pair of facts the bubble page has to distinguish."""
        self.assertTrue(self.can_read(self.alice, self.csit))
        self.assertIsNone(user_level_on(self.alice, self.csit))

    def test_staff_reads_everything(self):
        self.assertTrue(self.can_read(self.staff, self.bba))


class ModeratedBubbleTests(TreeFixtureMixin, TestCase):
    def test_moderator_covers_own_bubble_and_below(self):
        moderated = moderated_bubble_ids(self.cr_a)
        self.assertEqual(moderated, {self.sec_a.id, self.dbms.id})

    def test_moderation_never_flows_upward(self):
        """A CR moderates their class, not the semester that contains it.

        This is the asymmetry with visibility: reads run both up and down the
        tree, authority only ever runs down.
        """
        moderated = moderated_bubble_ids(self.cr_a)
        for bubble in (self.sem5, self.csit, self.campus):
            self.assertNotIn(bubble.id, moderated)

    def test_owner_moderates_whole_subtree(self):
        moderated = moderated_bubble_ids(self.teacher)
        for bubble in (self.sem5, self.sem8, self.sec_a, self.sec_b, self.dbms):
            self.assertIn(bubble.id, moderated)
        self.assertNotIn(self.campus.id, moderated)
        self.assertNotIn(self.bba.id, moderated)

    def test_plain_member_moderates_nothing(self):
        self.assertEqual(moderated_bubble_ids(self.alice), set())

    def test_staff_is_unrestricted(self):
        self.assertIsNone(moderated_bubble_ids(self.staff))
