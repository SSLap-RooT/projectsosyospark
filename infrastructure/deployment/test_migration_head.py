"""Current repository tip is dynamic; historical identity remains independently pinned."""
import json
import unittest
from unittest.mock import patch

import migration
from test_migration import MigrationFixtures


class CurrentHeadTests(MigrationFixtures, unittest.TestCase):
    historical = False

    def test_repository_head_and_complete_ledger(self):
        wanted = migration.chain(self.new)
        self.assertEqual(self.plan()[2], wanted[len(migration.chain(self.old)):])
        before = self.plan()
        with patch.object(migration, 'ledger', return_value=self.after()):
            migration.verify(self.new, self.old, before)

    def test_valid_future_migration_preserves_history_and_verifies(self):
        original = self.plan()
        data = self.journal(self.new)
        last = data['entries'][-1]
        tag = f"{int(last['tag'][:4]) + 1:04d}_future_fixture"
        entry = dict(last, idx=len(data['entries']), tag=tag, when=last['when'] + 1000)
        data['entries'].append(entry)
        self.write_journal(self.new, data)
        sql = self.new / f'packages/database/drizzle/{tag}.sql'
        sql.write_text('select 123456789; -- future fixture only\n')
        before = self.plan()
        self.assertEqual(before[0][:-1], original[0])
        self.assertEqual(before[2][:-1], original[2])
        self.assertEqual(before[2][-1][0], entry)
        after = self.after()
        with patch.object(migration, 'ledger', return_value=after):
            migration.verify(self.new, self.old, before)
        # A valid suffix must not mask tampering with its applied hash/timestamp.
        for row in (dict(after[-1], hash='f' * 64),
                    dict(after[-1], created_at=entry['when'] + 1)):
            with self.subTest(row=json.dumps(row)), self.assertRaises(ValueError):
                self.plan(after[:-1] + [row])
        historical = self.new / 'packages/database/drizzle/0054_welcome_system_notifications.sql'
        historical.write_bytes(historical.read_bytes() + b'\n-- rewrite')
        with self.assertRaisesRegex(ValueError, 'history rewritten'):
            self.plan()

    def test_missing_historical_sql_fails_with_current_head(self):
        (self.new / 'packages/database/drizzle/0054_welcome_system_notifications.sql').unlink()
        with self.assertRaises(FileNotFoundError):
            self.plan()