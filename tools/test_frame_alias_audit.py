"""Failure/cleanup contracts with fake SPICE; real-FK execution is separate evidence."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import numpy as np
from tools.audit_frame_alias import audit


class FakeSpice:
    def __init__(self):
        self.clears=0;self.loads=0;self.relative=31009
        self.tk=np.eye(3);self.transform=np.eye(3);self.raise_load=False
    def kclear(self):self.clears+=1
    def furnsh(self,path):
        self.loads+=1
        if self.raise_load:raise RuntimeError('deliberate load failure')
    def namfrm(self,name):return {'MOON_ME':31001,'FIXTURE_TARGET':31009}.get(name,0)
    def tkfram(self,frame):return self.tk,self.relative
    def pxform(self,*args):return self.transform
    def tkvrsn(self,*args):return 'FAKE — NOT A REAL TOOLKIT'


class AliasTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.root=Path(self.temp.name)
        self.kernel=self.root/'fixture.tf';self.kernel.write_bytes(b'SYNTHETIC FK BYTES')
        self.metadata=self.root/'ephem.json'
        self.meta={'frame':'FIXTURE_TARGET','kernel_sha256':{
            self.kernel.name:hashlib.sha256(self.kernel.read_bytes()).hexdigest()}}
        self.save()
    def tearDown(self):self.temp.cleanup()
    def save(self):self.metadata.write_text(json.dumps(self.meta))

    def test_scoped_identity_pass_and_pool_cleanup(self):
        s=FakeSpice();r=audit(self.kernel,self.metadata,s)
        self.assertEqual(r['status'],'PASS');self.assertEqual(s.clears,2)
        self.assertEqual(s.loads,1);self.assertEqual(len(r['transforms']),4)
        self.assertEqual(r['tkMaxAbsIdentityError'],0)
        self.assertIn('not absolute lunar orientation',r['scope'])

    def test_hash_mismatch_stops_before_spice_is_invoked(self):
        self.meta['kernel_sha256'][self.kernel.name]='f'*64;self.save()
        s=FakeSpice();r=audit(self.kernel,self.metadata,s)
        self.assertEqual(r['status'],'FAIL');self.assertEqual(s.clears,0)
        self.assertEqual(s.loads,0)

    def test_wrong_direct_base_does_not_pass_on_sampled_identity_alone(self):
        s=FakeSpice();s.relative=31008
        self.assertEqual(audit(self.kernel,self.metadata,s)['status'],'FAIL')

    def test_nonidentity_direct_matrix_is_detected(self):
        s=FakeSpice();s.tk[0,1]=1e-5
        self.assertEqual(audit(self.kernel,self.metadata,s)['status'],'FAIL')

    def test_nonidentity_sampled_transform_is_detected(self):
        s=FakeSpice();s.transform[0,1]=1e-5
        self.assertEqual(audit(self.kernel,self.metadata,s)['status'],'FAIL')

    def test_nonfinite_matrices_fail_and_clear_pool(self):
        for matrix in ('tk','transform'):
            with self.subTest(matrix=matrix):
                s=FakeSpice();getattr(s,matrix)[0,0]=float('nan')
                with self.assertRaises(ValueError):audit(self.kernel,self.metadata,s)
                self.assertEqual(s.clears,2)

    def test_missing_metadata_does_not_guess_frame_or_hash(self):
        for m in ({}, {'frame':None,'kernel_sha256':{}},
                  {'frame':'FIXTURE_TARGET','kernel_sha256':{'fixture.tf':'bad'}}):
            with self.subTest(m=m):
                self.metadata.write_text(json.dumps(m));s=FakeSpice()
                with self.assertRaises(ValueError):audit(self.kernel,self.metadata,s)
                self.assertEqual(s.clears,0)

    def test_load_failure_cleans_pool(self):
        s=FakeSpice();s.raise_load=True
        with self.assertRaises(RuntimeError):audit(self.kernel,self.metadata,s)
        self.assertEqual(s.clears,2)

    def test_cli_error_invalidates_stale_report_and_preserves_inputs(self):
        script=Path(__file__).with_name('audit_frame_alias.py');out=self.root/'out.json'
        out.write_text('{"status":"PASS"}')
        self.metadata.write_text('{}')
        q=subprocess.run([sys.executable,str(script),'--kernel',str(self.kernel),
            '--metadata',str(self.metadata),'--out',str(out)],capture_output=True,text=True)
        self.assertEqual(q.returncode,1);self.assertEqual(json.loads(out.read_text())['status'],'ERROR')
        before=self.kernel.read_bytes()
        q=subprocess.run([sys.executable,str(script),'--kernel',str(self.kernel),
            '--metadata',str(self.metadata),'--out',str(self.kernel)],capture_output=True,text=True)
        self.assertEqual(q.returncode,1);self.assertEqual(self.kernel.read_bytes(),before)


if __name__=='__main__':unittest.main()
