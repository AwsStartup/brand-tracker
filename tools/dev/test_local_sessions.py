import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import json
import subprocess

spec = importlib.util.spec_from_file_location('brandtracker_local', Path(__file__).with_name('local.py'))
local = importlib.util.module_from_spec(spec)
spec.loader.exec_module(local)


class SessionSyncTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='brandtracker-session-sync-')
        self.root = Path(self.temp.name)
        self.directory = self.root / '.secrets/native-search'
        self.directory.mkdir(parents=True)
        self.root_patch = patch.object(local, 'ROOT', self.root)
        self.root_patch.start()
        self.addCleanup(self.root_patch.stop)
        self.addCleanup(self.temp.cleanup)

    def test_unknown_names_are_not_copied_and_invalid_json_shape_stops_before_docker(self):
        (self.directory / 'unrelated.json').write_text('{}')
        with patch.object(local, 'run') as run:
            local.sync_sessions()
            run.assert_not_called()
        (self.directory / 'facebook.json').write_text('{"cookies":"wrong","origins":[]}')
        with patch.object(local, 'run') as run:
            with self.assertRaises(SystemExit):
                local.sync_sessions()
            run.assert_not_called()

    def test_symlink_is_rejected_before_docker_reads_the_target(self):
        target = self.root / 'outside.json'
        target.write_text('{"cookies":[],"origins":[]}')
        (self.directory / 'facebook.json').symlink_to(target)
        with patch.object(local, 'run') as run:
            with self.assertRaises(SystemExit):
                local.sync_sessions()
            run.assert_not_called()

    def test_valid_session_is_published_after_owner_and_permissions_without_secret_in_arguments(self):
        marker = 'synthetic-cookie-do-not-log'
        (self.directory / 'youtube.json').write_text(json.dumps({'cookies': [{'value': marker}], 'origins': []}))
        commands = []
        def run(args, capture=False, env=None):
            commands.append(args)
            return 'fixture-container' if args[-3:] == ['ps', '-q', 'api'] else '1654' if args[-2:] == ['id', '-u'] else ''
        with patch.object(local, 'run', side_effect=run):
            local.sync_sessions()
        actions = [arg for command in commands for arg in command if arg in ['chown', 'chmod', 'mv', 'rm']]
        self.assertEqual(['chown', 'chmod', 'mv', 'rm'], actions)
        self.assertTrue(any('600' in command for command in commands))
        self.assertTrue(any(command[-1] == '/app/state/native-search/youtube.json' and 'mv' in command for command in commands))
        self.assertNotIn(marker, repr(commands))

    def test_failed_publish_cleans_only_temporary_file(self):
        (self.directory / 'youtube.json').write_text('{"cookies":[],"origins":[]}')
        commands = []
        def run(args, capture=False, env=None):
            commands.append(args)
            if 'mv' in args:
                raise subprocess.CalledProcessError(1, args)
            return 'fixture-container' if args[-3:] == ['ps', '-q', 'api'] else '1654' if args[-2:] == ['id', '-u'] else ''
        with patch.object(local, 'run', side_effect=run):
            with self.assertRaises(subprocess.CalledProcessError):
                local.sync_sessions()
        self.assertEqual('rm', commands[-1][-3])
        self.assertIn('/app/state/native-search/youtube.json.incoming-', commands[-1][-1])


if __name__ == '__main__':
    unittest.main()
