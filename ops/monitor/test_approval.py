from unittest.mock import patch
from pathlib import Path
import importlib.util
import json,hmac,hashlib,unittest
spec=importlib.util.spec_from_file_location('approval',Path(__file__).with_name('deploy-approval.py'))
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
class ApprovalTest(unittest.TestCase):
    @patch.object(m,'run',return_value='["uid","ü@example.invalid"]')
    @patch.object(m,'load',return_value={'ADMIN_SMOKE_SESSION_TOKEN':'sample'})
    def test_context(self,*_):
        prefix,_=m.context({'SESSION_SECRET':'fictional'})
        self.assertEqual(prefix,'admin:mail:'+hmac.new(b'fictional','["admin-mail-v1","sample","uid","super_admin","ü@example.invalid"]'.encode(),hashlib.sha256).hexdigest())
    @patch.object(m,'context',return_value=('prefix','test@example.invalid'))
    @patch.object(m.http.client,'HTTPSConnection')
    @patch.object(m.secrets,'randbelow',return_value=123456)
    @patch.object(m.getpass,'getpass',return_value='000000')
    @patch.object(m,'redis',return_value='OK')
    def test_requires_mail(self,redis,prompt,rand,conn,context):
        response=conn.return_value.getresponse.return_value
        response.status=200
        response.read.return_value=b'{"id":"fake"}'
        cfg={'RESEND_FROM_EMAIL':'test@example.invalid','RESEND_API_KEY':'fake'}
        with self.assertRaises(SystemExit):m.approval(cfg)
        self.assertEqual(redis.call_count,1)
        prompt.return_value='223456'
        m.approval(cfg)
        redis.assert_called_with('SET prefix:ok 1 EX 5400')
if __name__=='__main__':unittest.main()
