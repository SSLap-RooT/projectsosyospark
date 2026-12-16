import unittest
from types import SimpleNamespace
from monitor import changes,disk,edge_summary,storage_summary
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
    def test_storage_change_and_archive_boundary(self):
        from unittest.mock import patch
        import os
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            history=root/'usage.json'
            usage=SimpleNamespace(free=5000,used=1000)
            history.write_text('corrupt')
            first=storage_summary(100000,usage,root,history)
            self.assertEqual(first,dict(freeBytes=5000,changeBytes=None,archiveAt=None))
            archive=root/'daily-19700103T000000Z-0123456789ab.dump'
            archive.write_bytes(b'fixture')
            os.utime(archive,(180000,180000))
            archive.chmod(0o644)
            self.assertIsNone(storage_summary(180000,usage,root,history)['archiveAt'])
            archive.chmod(0o600)
            usage.used=1100
            with patch.object(Path,'lstat',return_value=SimpleNamespace(st_mode=0o100600,st_size=7,st_nlink=1,st_uid=0,st_mtime=180000)):
                result=storage_summary(186400,usage,root,history)
            self.assertEqual(result,dict(freeBytes=5000,changeBytes=100,archiveAt=180000))
            archive.unlink()
            archive.symlink_to(history)
            self.assertIsNone(storage_summary(186401,usage,root,history)['archiveAt'])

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
