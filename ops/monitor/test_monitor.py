import unittest
from types import SimpleNamespace
from monitor import changes,disk,edge_summary
from pathlib import Path
import tempfile
class Monitor(unittest.TestCase):
    def test_counts_no_identifiers(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)
            (p/'sosyospark-security.log').write_text('1800000000.123 bot 403\n1800000001.120 scan 404\n1800000001.120 private 404\n')
            result=edge_summary(1800000010,p)
            self.assertEqual(len(result['recent']),2)
            self.assertEqual(result['counts']['scan'],1)
            self.assertNotIn('private',str(result))
    def test_thresholds(self):
        self.assertEqual([disk(SimpleNamespace(free=n*1024**3,total=40*1024**3))[0] for n in (8,8.5,12)],[2,1,0])
    def test_suppress_repeat_recover(self):
        a={'redis':(2,'Hata')}
        state,lines=changes({},a,100)
        self.assertFalse(lines)
        state,lines=changes(state,a,220)
        self.assertTrue(lines)
        state,lines=changes(state,a,400)
        self.assertFalse(lines)
        state,lines=changes(state,a,22000)
        self.assertTrue(lines)
        self.assertTrue(changes(state,{},22200)[1])
    def test_backup_failure_immediate(self):
        self.assertTrue(changes({},{'backup':(2,'Sorun')},123)[1])
if __name__=='__main__':unittest.main()
