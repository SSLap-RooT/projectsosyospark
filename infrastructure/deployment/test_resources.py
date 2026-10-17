"""Fake-clock resource retries; no real waits, process kills or host mutations."""
import unittest
from unittest.mock import patch
import resources


class ResourceWaitTests(unittest.TestCase):
    def setUp(self):
        self.now = 0
        clock = patch.object(resources.time, 'monotonic', side_effect=lambda: self.now)
        sleep = patch.object(resources.time, 'sleep', side_effect=self.advance)
        self.clock = clock.start()
        self.sleep = sleep.start()
        self.addCleanup(clock.stop)
        self.addCleanup(sleep.stop)

    def advance(self, seconds):
        self.now += seconds

    def test_ready_is_immediate(self):
        self.assertEqual(resources.wait_for_load(lambda: 4000), 4000)
        self.sleep.assert_not_called()

    def test_transient_load_recovers(self):
        from unittest.mock import Mock
        check = Mock(side_effect=[resources.LoadBusy('busy'), 4000])
        event = Mock()
        self.assertEqual(resources.wait_for_load(check, event), 4000)
        self.assertEqual(check.call_count, 2)
        event.assert_called_once_with()
        self.assertEqual(self.now, 15)

    def test_sustained_load_is_bounded(self):
        def busy():
            raise resources.LoadBusy('busy')
        with self.assertRaisesRegex(resources.LoadBusy, 'bounded wait'):
            resources.wait_for_load(busy, timeout=31)
        self.assertEqual(self.now, 31)
        self.assertEqual([call.args[0] for call in self.sleep.call_args_list], [15, 15, 1])

    def test_memory_and_cgroup_failures_are_not_retried(self):
        for error in (RuntimeError('memory'), RuntimeError('cgroups'), OSError('read failed')):
            with self.subTest(error=error):
                def fail():
                    raise error
                with self.assertRaises(type(error)):
                    resources.wait_for_load(fail)
        self.sleep.assert_not_called()

    def test_interruption_is_not_swallowed(self):
        def stop():
            raise KeyboardInterrupt()
        with self.assertRaises(KeyboardInterrupt):
            resources.wait_for_load(stop)
        self.sleep.assert_not_called()

    def test_no_unbounded_or_negative_timeout(self):
        for timeout in (-1, 181, float('inf'), float('nan')):
            with self.assertRaises(ValueError):
                resources.wait_for_load(lambda: 4000, timeout=timeout)

    def test_runtime_gate_waits_and_publishes_running(self):
        import io
        import detached
        log = io.StringIO()
        with patch.object(resources.Path, 'read_text', return_value='MemAvailable: 4194304 kB\n'), \
                patch.object(detached.deploy, 'resource_check', side_effect=[resources.LoadBusy('busy'), 4000]):
            detached.resource_gate(detached.Events(log))
        self.assertIn('"status": "RUNNING"', log.getvalue())
        self.assertIn('"status": "PASS"', log.getvalue())
        self.assertEqual(self.now, 15)

    def test_cgroup_failure_does_not_wait_even_if_cpu_is_busy(self):
        def read(path):
            return ('MemAvailable: 4194304 kB\n' if str(path) == '/proc/meminfo' else 'cpu memory')
        with patch.object(resources.Path, 'read_text', read), \
                patch.object(resources.os, 'getloadavg', return_value=(100, 0, 0)):
            with self.assertRaisesRegex(RuntimeError, 'cgroup'):
                resources.wait_for_load()
        self.sleep.assert_not_called()


if __name__ == '__main__':
    unittest.main()
