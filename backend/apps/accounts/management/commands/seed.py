"""Seed the database with realistic dummy data for CHAUTARI.

Usage:
    python manage.py seed                # default: creates ~30 users + tree + content
    python manage.py seed --reset        # wipe existing seed data first
    python manage.py seed --users 60     # control user count

Login as any seeded user with password "chautari123", or use the staff
account `staff` (also "chautari123") for full admin access.
"""

from __future__ import annotations

import random
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import Role
from apps.bubbles.models import Bubble, BubbleJoinRequest, BubbleMembership, PermissionLevel
from apps.chat.models import DirectMessage, DirectThread, Room, RoomMembership, RoomMessage
from apps.forums.models import (
    Comment,
    Forum,
    ForumType,
    PollOption,
    PollVote,
    Post,
    PostShare,
    Report,
    Vote,
)

User = get_user_model()
PASSWORD = 'chautari123'

FIRST_NAMES = [
    'Aarav', 'Aastha', 'Bibek', 'Bishal', 'Deepa', 'Dipesh', 'Ishita', 'Kabir',
    'Kritika', 'Manoj', 'Nabin', 'Nisha', 'Pooja', 'Prabin', 'Pratima', 'Rajesh',
    'Rashmi', 'Riya', 'Roshan', 'Sabina', 'Saroj', 'Shreya', 'Sneha', 'Sujan',
    'Sumit', 'Sushmita', 'Tara', 'Ujjwal', 'Yamuna', 'Yogesh',
]
LAST_NAMES = [
    'Adhikari', 'Bhandari', 'Bhattarai', 'Dahal', 'Gurung', 'Joshi', 'Karki',
    'Khadka', 'Magar', 'Maharjan', 'Pandey', 'Pokharel', 'Rai', 'Rana', 'Regmi',
    'Sharma', 'Shrestha', 'Tamang', 'Thapa', 'Yadav',
]

DISCUSSION_TITLES = [
    'Best resources for learning Django?',
    'Anyone forming a study group for the midterm?',
    'Lab today: bring your own laptop',
    'Confused about question 4 in the assignment',
    'Internship opportunities posted on the notice board',
    'Project ideas for our final-year submission',
    'How are you preparing for the practical exam?',
    'Tips for the data structures unit test',
]
DISCUSSION_BODIES = [
    "I've been working through the official tutorial and it's been pretty helpful. Anyone have other suggestions?",
    "We could meet at the library around 4pm. Let me know if you're in!",
    'Reminder from the TA: the lab demo will be on docker today.',
    "I keep getting a TypeError on the recursive case. Walking through it on paper now.",
    'Three companies have posted JD on the noticeboard near the dean office. Worth checking out.',
    "Thinking of building a campus event tracker using DRF + React. Looking for 2 collaborators.",
    'Past papers + group revision over chai. Classic combo.',
    'Try the cheat sheet on Big-O notation: saved my week.',
]
NOTICE_TITLES = [
    'Mid-term examination schedule released',
    'Holiday on Friday for cultural festival',
    'New library timings starting next week',
    'Mandatory orientation for new students',
]
NOTICE_BODIES = [
    'Please find the attached schedule on the official noticeboard. Exams begin next Monday.',
    'The campus will remain closed on Friday in observance of the festival. Classes resume Monday.',
    'Library will be open from 7am to 9pm on weekdays starting Monday.',
    'All first-year students are required to attend the orientation in the main hall at 10 AM.',
]
POLL_TITLES = [
    'Pick a slot for the guest lecture',
    'Which framework should we cover in the workshop?',
    'Vote for the class trip destination',
]
POLL_OPTIONS_BY_TITLE = {
    'Pick a slot for the guest lecture': ['Mon 2pm', 'Wed 11am', 'Fri 4pm'],
    'Which framework should we cover in the workshop?': ['Django', 'FastAPI', 'Flask'],
    'Vote for the class trip destination': ['Pokhara', 'Chitwan', 'Nagarkot', 'Lumbini'],
}
COMMENT_BODIES = [
    "Good point: I hadn't thought of that.",
    "Strongly agree.",
    "Counter-argument: have you considered the edge case where input is empty?",
    "Where did you find this?",
    "+1, this matches what the TA said today.",
    "Pinging @teacher for clarification.",
    "Thanks for sharing!",
    "Could we add a section about testing?",
]
ROOM_NAMES = [
    'BIT-1A General',
    'CSIT Project Hub',
    'Late-night coders',
    'Final year: Resources',
    'Mathematics doubts',
]
ROOM_MESSAGES = [
    'Anyone here?', 'has anyone uploaded the slides yet?', 'on my way to the lab',
    'see you guys tomorrow', 'who has the link to today’s recording?', 'the assignment is due tonight',
    'thanks team!', 'gn all', 'let’s sync up at 9 pm', 'shared the doc above',
]
DM_MESSAGES = [
    'hey, did you finish the assignment?', 'not yet 😅', 'can we hop on a call?',
    'check the lab guidelines', 'thanks!', 'np', 'see you in class', 'mailed it just now',
]


def fake_username(taken: set[str]) -> str:
    while True:
        first = random.choice(FIRST_NAMES).lower()
        last = random.choice(LAST_NAMES).lower()
        suffix = random.randint(10, 999)
        username = f'{first}.{last}{suffix}'
        if username not in taken:
            taken.add(username)
            return username


class Command(BaseCommand):
    help = 'Seed the database with fake academic data.'

    def add_arguments(self, parser):
        parser.add_argument('--reset', action='store_true', help='Wipe existing rows first.')
        parser.add_argument('--users', type=int, default=30, help='Number of users to create (in addition to staff).')

    @transaction.atomic
    def handle(self, *args, **opts):
        random.seed(42)
        if opts['reset']:
            self.stdout.write(self.style.WARNING('Wiping existing data…'))
            self._reset()

        users = self._create_users(opts['users'])
        bubbles = self._create_bubble_tree(users['staff'])
        self._assign_memberships(users, bubbles)
        forums_by_bubble = self._create_forums(users, bubbles)
        self._create_posts_and_comments(users, forums_by_bubble)
        self._create_broadcast_posts(users, bubbles)
        self._create_rooms_and_dms(users, bubbles)
        self._create_join_requests(users, bubbles)
        self._create_moderation_queue(users, bubbles)

        self.stdout.write(self.style.SUCCESS('\n✓ Seed complete.'))
        self.stdout.write(f'  Users:       {User.objects.count()}')
        self.stdout.write(f'  Bubbles:     {Bubble.objects.count()}')
        self.stdout.write(f'  Forums:      {Forum.objects.count()}')
        self.stdout.write(f'  Posts:       {Post.objects.count()}')
        self.stdout.write(f'  Comments:    {Comment.objects.count()}')
        self.stdout.write(f'  Rooms:       {Room.objects.count()}')
        self.stdout.write(f'  DMs:         {DirectMessage.objects.count()}')
        self.stdout.write('')
        self.stdout.write(self.style.NOTICE(f'Login: any user with password "{PASSWORD}".'))
        self.stdout.write(self.style.NOTICE('Try: staff / pradip.teacher123 / sneha.cr456 / any random student.'))

    # ------------------------------------------------------------------ helpers

    def _reset(self):
        # Order matters because of FKs.
        DirectMessage.objects.all().delete()
        DirectThread.objects.all().delete()
        RoomMessage.objects.all().delete()
        RoomMembership.objects.all().delete()
        Room.objects.all().delete()
        Vote.objects.all().delete()
        PollVote.objects.all().delete()
        PollOption.objects.all().delete()
        Comment.objects.all().delete()
        Post.objects.all().delete()
        Forum.objects.all().delete()
        BubbleJoinRequest.objects.all().delete()
        BubbleMembership.objects.all().delete()
        Bubble.objects.all().delete()
        User.objects.exclude(is_superuser=True).delete()

    def _create_users(self, n_students: int) -> dict[str, list]:
        self.stdout.write('Creating users…')
        taken: set[str] = set(User.objects.values_list('username', flat=True))

        # Staff (root)
        staff, created = User.objects.get_or_create(
            username='staff',
            defaults={
                'email': 'staff@chautari.edu',
                'role': Role.STAFF,
                'first_name': 'Anita',
                'last_name': 'Adhikari',
                'institution': 'Patan Multiple Campus',
                'is_staff': True,
                'is_superuser': True,
                'bio': 'Campus IT lead: Root admin of CHAUTARI.',
            },
        )
        if created:
            staff.set_password(PASSWORD)
            staff.save()

        # 4 teachers, 6 CRs, rest students
        teachers, crs, students = [], [], []

        teacher_names = [
            ('pradip.teacher', 'Pradip', 'Sharma'),
            ('saraswati.teacher', 'Saraswati', 'Rana'),
            ('rajan.teacher', 'Rajan', 'Khadka'),
            ('mira.teacher', 'Mira', 'Pandey'),
        ]
        for uname_base, fn, ln in teacher_names:
            uname = uname_base + str(random.randint(100, 999))
            taken.add(uname)
            t = User.objects.create_user(
                username=uname,
                email=f'{uname}@chautari.edu',
                password=PASSWORD,
                first_name=fn,
                last_name=ln,
                role=Role.TEACHER,
                institution='Patan Multiple Campus',
                bio=f'Faculty member, dept of CSIT.',
            )
            teachers.append(t)

        cr_names = [
            ('sneha.cr', 'Sneha', 'Maharjan'),
            ('aakash.cr', 'Aakash', 'Thapa'),
            ('priya.cr', 'Priya', 'Joshi'),
            ('bibek.cr', 'Bibek', 'Gurung'),
            ('riya.cr', 'Riya', 'Shrestha'),
            ('manish.cr', 'Manish', 'Yadav'),
        ]
        for uname_base, fn, ln in cr_names:
            uname = uname_base + str(random.randint(100, 999))
            taken.add(uname)
            c = User.objects.create_user(
                username=uname,
                email=f'{uname}@chautari.edu',
                password=PASSWORD,
                first_name=fn,
                last_name=ln,
                role=Role.CR,
                institution='Patan Multiple Campus',
                bio='Class Representative.',
            )
            crs.append(c)

        for _ in range(max(0, n_students - len(teachers) - len(crs) - 1)):
            uname = fake_username(taken)
            fn = random.choice(FIRST_NAMES)
            ln = random.choice(LAST_NAMES)
            s = User.objects.create_user(
                username=uname,
                email=f'{uname}@chautari.edu',
                password=PASSWORD,
                first_name=fn,
                last_name=ln,
                role=Role.STUDENT,
                institution='Patan Multiple Campus',
            )
            students.append(s)

        self.stdout.write(f'  staff: 1, teachers: {len(teachers)}, CRs: {len(crs)}, students: {len(students)}')
        return {'staff': staff, 'teachers': teachers, 'crs': crs, 'students': students}

    def _create_bubble_tree(self, staff: User) -> dict[str, list[Bubble]]:
        self.stdout.write('Creating bubble tree…')
        result: dict[str, list[Bubble]] = {'campus': [], 'program': [], 'semester': [], 'section': [], 'subject': []}

        campus = Bubble.objects.create(
            name='Patan Multiple Campus',
            slug='patan-multiple-campus',
            bubble_type='campus',
            description='A college under Tribhuvan University.',
            created_by=staff,
        )
        result['campus'].append(campus)

        programs_spec = [
            ('BIT', 'Bachelor of Information Technology'),
            ('CSIT', 'Bachelor of Computer Science & IT'),
            ('BBA', 'Bachelor of Business Administration'),
        ]
        program_subjects = {
            'BIT': ['Mathematics', 'Programming', 'Database', 'Networking'],
            'CSIT': ['Discrete Math', 'C Programming', 'Digital Logic', 'Statistics'],
            'BBA': ['Microeconomics', 'Accounting', 'Marketing', 'Statistics'],
        }
        for code, full_name in programs_spec:
            program = Bubble.objects.create(
                name=code, slug=code.lower(), bubble_type='program',
                description=full_name, parent=campus, created_by=staff,
            )
            result['program'].append(program)

            for sem_n in [1, 2]:
                semester = Bubble.objects.create(
                    name=f'Semester {sem_n}', slug=f'sem-{sem_n}',
                    bubble_type='semester', parent=program, created_by=staff,
                )
                result['semester'].append(semester)

                for sec_letter in ['A', 'B']:
                    section = Bubble.objects.create(
                        name=f'Section {sec_letter}', slug=f'sec-{sec_letter.lower()}',
                        bubble_type='section', parent=semester, created_by=staff,
                    )
                    result['section'].append(section)

                    for subj in program_subjects[code]:
                        subject = Bubble.objects.create(
                            name=subj, slug=subj.lower().replace(' ', '-'),
                            bubble_type='subject', parent=section, created_by=staff,
                        )
                        result['subject'].append(subject)

        total = sum(len(v) for v in result.values())
        self.stdout.write(f'  {total} bubbles created.')
        return result

    def _assign_memberships(self, users, bubbles):
        self.stdout.write('Assigning memberships…')
        staff = users['staff']
        # Staff is implicit Root via accounts.Role; still record explicit membership at campus.
        for campus in bubbles['campus']:
            BubbleMembership.objects.get_or_create(
                bubble=campus, user=staff,
                defaults={'level': PermissionLevel.ROOT, 'granted_by': staff},
            )

        # Teachers → Owner on a program, Mod on its subjects
        for i, teacher in enumerate(users['teachers']):
            program = bubbles['program'][i % len(bubbles['program'])]
            BubbleMembership.objects.get_or_create(
                bubble=program, user=teacher,
                defaults={'level': PermissionLevel.OWNER, 'granted_by': staff},
            )
            # Mod on a couple of random subjects
            for subject in random.sample(bubbles['subject'], k=min(3, len(bubbles['subject']))):
                BubbleMembership.objects.get_or_create(
                    bubble=subject, user=teacher,
                    defaults={'level': PermissionLevel.MOD, 'granted_by': staff},
                )

        # CRs → Mod on a section
        for i, cr in enumerate(users['crs']):
            section = bubbles['section'][i % len(bubbles['section'])]
            BubbleMembership.objects.get_or_create(
                bubble=section, user=cr,
                defaults={'level': PermissionLevel.MOD, 'granted_by': staff},
            )

        # Students → Member of a section + its subjects
        for student in users['students']:
            section = random.choice(bubbles['section'])
            BubbleMembership.objects.get_or_create(
                bubble=section, user=student,
                defaults={'level': PermissionLevel.MEMBER, 'granted_by': staff},
            )
            for subject in section.get_descendants().filter(bubble_type='subject'):
                if random.random() < 0.7:
                    BubbleMembership.objects.get_or_create(
                        bubble=subject, user=student,
                        defaults={'level': PermissionLevel.MEMBER, 'granted_by': staff},
                    )

    def _create_forums(self, users, bubbles) -> dict[int, list[Forum]]:
        self.stdout.write('Creating forums…')
        forums_by_bubble: dict[int, list[Forum]] = {}
        staff = users['staff']

        # Campus-wide: the boards that make the top of the tree worth having.
        # Without these the campus bubble looks like an empty placeholder, when
        # in fact it is the only place a message reaches the whole institution.
        campus_forums: list[Forum] = []
        program_forums: list[Forum] = []
        for campus in bubbles['campus']:
            campus_forums.append(Forum.objects.create(
                bubble=campus, title='Campus notices', forum_type=ForumType.NOTICE,
                description='Official announcements for the whole campus. Staff only.',
                allow_comments=False, created_by=staff,
            ))
            campus_forums.append(Forum.objects.create(
                bubble=campus, title='Campus square', forum_type=ForumType.DISCUSSION,
                description=(
                    'Open to every student on campus. Events, hackathons, lost and found, '
                    'anything that is not for one section alone.'
                ),
                created_by=staff,
            ))

        # Per-programme: where one batch reaches another. A Semester 2 student
        # cannot post into Semester 8 (siblings), but both read the programme
        # above them, so this is where a farewell or an inter-batch event goes.
        for program in bubbles['program']:
            mod_user = self._pick_mod_for(program, users) or staff
            program_forums.append(Forum.objects.create(
                bubble=program, title=f'{program.name} notices', forum_type=ForumType.NOTICE,
                description=f'Official notices for everyone in {program.name}.',
                allow_comments=False, created_by=mod_user,
            ))
            program_forums.append(Forum.objects.create(
                bubble=program, title=f'{program.name} common room',
                forum_type=ForumType.DISCUSSION,
                description=f'All batches of {program.name}, all semesters, one room.',
                created_by=mod_user,
            ))

        # Per-section: 1 notice forum + 1 discussion + 1 poll
        for section in bubbles['section']:
            mod_user = self._pick_mod_for(section, users) or staff
            f1 = Forum.objects.create(
                bubble=section, title='Section announcements', forum_type=ForumType.NOTICE,
                description='Official notices for this section.', allow_comments=False,
                created_by=mod_user,
            )
            f2 = Forum.objects.create(
                bubble=section, title='General discussion', forum_type=ForumType.DISCUSSION,
                description='Open chat about classes, assignments, and life.',
                created_by=mod_user,
            )
            f3 = Forum.objects.create(
                bubble=section, title='Section polls', forum_type=ForumType.POLL,
                description='Vote on section-wide decisions.',
                created_by=mod_user,
            )
            forums_by_bubble[section.id] = [f1, f2, f3]

        # Per-subject: a discussion forum
        for subject in bubbles['subject']:
            mod_user = self._pick_mod_for(subject, users) or staff
            f = Forum.objects.create(
                bubble=subject, title=f'{subject.name} discussion',
                forum_type=ForumType.DISCUSSION,
                description=f'Coursework discussion for {subject.name}.',
                created_by=mod_user,
            )
            forums_by_bubble[subject.id] = [f]

        return forums_by_bubble

    def _pick_mod_for(self, bubble, users):
        ancestor_ids = list(bubble.get_ancestors(include_self=True).values_list('id', flat=True))
        membership = BubbleMembership.objects.filter(
            bubble_id__in=ancestor_ids,
            level__in=[PermissionLevel.MOD, PermissionLevel.OWNER, PermissionLevel.ROOT],
        ).select_related('user').first()
        return membership.user if membership else None

    def _create_posts_and_comments(self, users, forums_by_bubble):
        self.stdout.write('Creating posts & comments…')
        all_users = users['teachers'] + users['crs'] + users['students']
        now = timezone.now()

        for forum_list in forums_by_bubble.values():
            for forum in forum_list:
                if forum.forum_type == ForumType.NOTICE:
                    n_posts = random.randint(2, 4)
                    titles = NOTICE_TITLES
                    bodies = NOTICE_BODIES
                    authors = users['teachers'] + users['crs'] + [users['staff']]
                elif forum.forum_type == ForumType.POLL:
                    n_posts = random.randint(1, 2)
                    titles = POLL_TITLES
                    bodies = ['']
                    authors = users['teachers'] + users['crs']
                else:
                    n_posts = random.randint(3, 7)
                    titles = DISCUSSION_TITLES
                    bodies = DISCUSSION_BODIES
                    authors = all_users

                for i in range(n_posts):
                    title = random.choice(titles)
                    body = random.choice(bodies) if bodies else ''
                    author = random.choice(authors)
                    age = timedelta(days=random.randint(0, 14), hours=random.randint(0, 23))
                    post = Post.objects.create(
                        forum=forum, title=title, body=body, author=author,
                        is_pinned=(i == 0 and forum.forum_type == ForumType.NOTICE),
                    )
                    Post.objects.filter(pk=post.pk).update(created_at=now - age)

                    # Poll options
                    if forum.forum_type == ForumType.POLL:
                        options = POLL_OPTIONS_BY_TITLE.get(title, ['Yes', 'No', 'Maybe'])
                        opt_objs = [
                            PollOption.objects.create(post=post, text=opt, order=idx)
                            for idx, opt in enumerate(options)
                        ]
                        # Cast random poll votes
                        for voter in random.sample(all_users, k=min(len(all_users), random.randint(5, 18))):
                            PollVote.objects.create(option=random.choice(opt_objs), user=voter)

                    # Up/down votes
                    for voter in random.sample(all_users, k=min(len(all_users), random.randint(2, 12))):
                        Vote.objects.update_or_create(
                            user=voter, post=post,
                            defaults={'value': random.choices([1, -1], weights=[5, 1])[0]},
                        )

                    # Comments (only if allowed)
                    if forum.allow_comments:
                        n_comments = random.randint(0, 6)
                        last_top_level = []
                        for _ in range(n_comments):
                            commenter = random.choice(all_users)
                            parent = None
                            if last_top_level and random.random() < 0.4:
                                parent = random.choice(last_top_level)
                            c = Comment.objects.create(
                                post=post, author=commenter, parent=parent,
                                body=random.choice(COMMENT_BODIES),
                            )
                            if parent is None:
                                last_top_level.append(c)
                            for voter in random.sample(all_users, k=random.randint(0, 4)):
                                Vote.objects.update_or_create(
                                    user=voter, comment=c,
                                    defaults={'value': random.choices([1, -1], weights=[6, 1])[0]},
                                )

    def _create_broadcast_posts(self, users, bubbles):
        """Posts that only make sense at the top of the tree.

        Without these the campus and programme bubbles look like empty
        placeholders, when they are in fact the only places a message reaches an
        audience wider than one section. Each demonstrates a real situation:
        a campus-wide event, and one batch reaching another.
        """
        self.stdout.write('Creating campus-wide & programme-wide posts…')
        now = timezone.now()
        staff = users['staff']
        a_student = random.choice(users['students'])
        a_cr = random.choice(users['crs']) if users['crs'] else a_student

        campus_ids = [b.id for b in bubbles['campus']]
        program_ids = [b.id for b in bubbles['program']]

        for forum in Forum.objects.filter(bubble_id__in=campus_ids):
            if forum.forum_type == ForumType.NOTICE:
                p = Post.objects.create(
                    forum=forum, author=staff, is_pinned=True,
                    title='Winter break: campus closed 25 Poush to 8 Magh',
                    body='All departments closed. Hostel residents should inform the warden.',
                )
                age = timedelta(days=3)
            else:
                p = Post.objects.create(
                    forum=forum, author=a_student,
                    title='HackPatan 2083: 24-hour hackathon, open to every programme',
                    body=(
                        'Teams of 3. BBA, BIT, BEd, everyone. Registration closes Friday. '
                        'Posting here because it is not a one-section thing.'
                    ),
                )
                age = timedelta(hours=6)
            Post.objects.filter(pk=p.pk).update(created_at=now - age)

        for forum in Forum.objects.filter(bubble_id__in=program_ids):
            if forum.forum_type == ForumType.DISCUSSION:
                p = Post.objects.create(
                    forum=forum, author=a_cr,
                    title='Farewell for the graduating batch: contributions and ideas',
                    body=(
                        'Juniors from every semester are chipping in. Posting at programme '
                        'level so the final-year batch actually sees it.'
                    ),
                )
                age = timedelta(days=1)
            else:
                teacher = random.choice(users['teachers']) if users['teachers'] else staff
                p = Post.objects.create(
                    forum=forum, author=teacher, is_pinned=True,
                    title='Board exam form deadline applies to every semester',
                    body='Submit through your CR by Friday. This applies to all batches.',
                )
                age = timedelta(days=2)
            Post.objects.filter(pk=p.pk).update(created_at=now - age)

    def _create_rooms_and_dms(self, users, bubbles):
        self.stdout.write('Creating rooms & DMs…')
        all_users = users['teachers'] + users['crs'] + users['students']
        now = timezone.now()

        for name in ROOM_NAMES:
            owner = random.choice(users['crs'] + users['teachers'])
            bubble = random.choice(bubbles['section']) if random.random() < 0.6 else None
            room = Room.objects.create(
                name=name, description=f'{name}: group chat.',
                bubble=bubble, is_private=False, created_by=owner,
            )
            members = random.sample(all_users, k=random.randint(8, min(20, len(all_users))))
            if owner not in members:
                members.append(owner)
            for u in members:
                RoomMembership.objects.get_or_create(
                    room=room, user=u,
                    defaults={'role': RoomMembership.Role.OWNER if u == owner else RoomMembership.Role.MEMBER},
                )
            n_msgs = random.randint(8, 25)
            for i in range(n_msgs):
                m = RoomMessage.objects.create(
                    room=room, sender=random.choice(members),
                    body=random.choice(ROOM_MESSAGES),
                )
                RoomMessage.objects.filter(pk=m.pk).update(
                    created_at=now - timedelta(minutes=(n_msgs - i) * random.randint(3, 30)),
                )

        # DMs: 12 random pairs
        pairs = set()
        for _ in range(15):
            a, b = random.sample(all_users, 2)
            key = tuple(sorted([a.id, b.id]))
            if key in pairs:
                continue
            pairs.add(key)
            thread = DirectThread.between(a, b)
            for i in range(random.randint(2, 8)):
                sender = random.choice([a, b])
                DirectMessage.objects.create(
                    thread=thread, sender=sender, body=random.choice(DM_MESSAGES),
                    is_read=(i < 2),
                )

    def _create_join_requests(self, users, bubbles):
        self.stdout.write('Creating join requests…')
        # Some students request to join sections they're not in.
        all_sections = bubbles['section']
        for student in random.sample(users['students'], k=min(8, len(users['students']))):
            current_sections = BubbleMembership.objects.filter(
                user=student, bubble__bubble_type='section',
            ).values_list('bubble_id', flat=True)
            candidates = [s for s in all_sections if s.id not in current_sections]
            if not candidates:
                continue
            target = random.choice(candidates)
            BubbleJoinRequest.objects.create(
                bubble=target, user=student,
                message=f'Hi, I transferred from another section and would like to join {target.name}.',
            )

    def _create_moderation_queue(self, users, bubbles):
        """One of each thing a moderator is asked to decide, so the queue is
        never empty in a demo: a report, a removal, and a sibling share."""
        self.stdout.write('Creating moderation queue…')
        sections = bubbles['section']
        if len(sections) < 2 or not users['students']:
            return

        section_posts = list(
            Post.objects.filter(forum__bubble__in=sections, is_removed=False).order_by('?')[:3]
        )
        if not section_posts:
            return

        # A report waiting on a moderator.
        reported = section_posts[0]
        reporter = next(
            (u for u in users['students'] if u.id != reported.author_id), users['students'][0],
        )
        Report.objects.get_or_create(
            reporter=reporter, post=reported,
            defaults={
                'reason': Report.Reason.OFF_TOPIC,
                'detail': 'This is about another section, not ours.',
            },
        )

        # Something already removed, to show the tombstone and the audit trail.
        if len(section_posts) > 1:
            mod = (
                BubbleMembership.objects
                .filter(bubble=section_posts[1].forum.bubble, level__in=['mod', 'owner'])
                .select_related('user').first()
            )
            if mod:
                section_posts[1].mark_removed(mod.user, 'Duplicate of the pinned notice.')

        # A farewell post asking a sibling section to join in: the case the
        # tree cannot serve on its own.
        origin, neighbour = sections[0], sections[1]
        farewell = Post.objects.filter(forum__bubble=origin).order_by('?').first()
        if farewell:
            PostShare.objects.get_or_create(
                post=farewell, bubble=neighbour,
                defaults={
                    'requested_by': farewell.author,
                    'message': 'Farewell is for the whole batch: come plan it with us.',
                },
            )
