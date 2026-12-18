"""Offline declaration/CLI contracts; no lunar physics validation."""
import copy
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from tools.compare_model_assumptions import BROWSER, PYTHON, compare, normalize


def browser():
    return {'schema': 'lunar-engineering-1',
        'modelAssumptions': {'schema': BROWSER,
            'units': {'skyDistance': 'km', 'terrainHeight': 'm', 'angles': 'degrees'},
            'coordinates': 'spherical latitude; east-positive longitude; local east/north/up projection',
            'bodyRadiiKm': {'moonReference': 1737.4, 'sun': 695700, 'earth': 6378.137},
            'ephemeris': {'frameFromMetadata': 'MOON_ME_DE440_ME421',
                'aberrationCorrectionFromMetadata': 'LT+S', 'observer': 'Moon-centre table',
                'interpolation': 'linear', 'kernelHashStatus': 'provided-unverified',
                'kernelSha256FromMetadata': {'test.bsp': 'a' * 64}}},
        'timeGrid': {'startMs': 1794614400000, 'endExclusiveMs': 1794700800000,
                     'stepMs': 3600000, 'sampling': 'left-endpoint constant over each interval'},
        'horizonRadiusKm': 300, 'azimuthStepDeg': .5}


class ComparisonTests(unittest.TestCase):
    def fields(self, result):
        return {r['field']: r for r in result['fields']}

    def test_self_comparison_does_not_certify_missing_terrain_or_locus(self):
        r=compare(browser(),browser())
        self.assertEqual(r['status'],'INDETERMINATE')
        self.assertEqual(r['differentCount'],0)
        self.assertEqual(self.fields(r)['terrain.identitySha256']['status'],'UNKNOWN')

    def test_worker_wrapper_and_raw_manifest_supported_without_mutation(self):
        b=browser();before=copy.deepcopy(b)
        r=compare({'report': b}, b['modelAssumptions'])
        self.assertEqual(r['differentCount'],0)
        self.assertEqual(b,before)
        self.assertIsNone(normalize(b['modelAssumptions'])['fields']['time.startUtc'])

    def test_real_python_factory_report_and_browser_detect_radius_difference(self):
        sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'engine'))
        from lunar.model_assumptions import ephemeris_assumptions,model_assumptions
        from lunar.mission_analysis import Request,SUN_RADIUS_KM,EARTH_RADIUS_KM
        m=model_assumptions(Request(-89,0,days=1),
            {'start_utc':'2026-11-14T00:00:00Z','end_utc':'2026-11-15T00:00:00Z','sample_count':25},
            ephemeris_assumptions(),sun_radius_km=SUN_RADIUS_KM,earth_radius_km=EARTH_RADIUS_KM)
        p={'site':{'study':{'modelAssumptions':m}}}
        r=compare(browser(),p);rows=self.fields(r)
        self.assertEqual(r['status'],'DIFFERENT_DECLARATIONS')
        self.assertEqual(rows['radiusKm.earth']['status'],'DIFFERENT')
        self.assertEqual(rows['radiusKm.earth']['right'],6371)
        self.assertEqual(rows['time.startUtc']['status'],'MATCH')
        self.assertEqual(rows['time.stepSeconds']['status'],'MATCH')
        self.assertEqual(rows['ephemeris.frame']['status'],'UNKNOWN')
        self.assertEqual(rows['time.samplingPolicy']['status'],'DIFFERENT')
        self.assertEqual(normalize(p)['fields'],normalize(p['site'])['fields'])

    def test_legacy_never_inherits_bundled_provenance(self):
        r=compare({'site':{'study':{'start_utc':'2026-11-14'}}},browser())
        self.assertEqual(r['status'],'INDETERMINATE')
        self.assertTrue(all(x['status']=='UNKNOWN' for x in r['fields']))

    def test_alias_difference_is_flagged_without_claiming_physical_inequivalence(self):
        a=browser();b=copy.deepcopy(a)
        b['modelAssumptions']['ephemeris']['frameFromMetadata']='MOON_ME'
        r=compare(a,b)
        self.assertEqual(self.fields(r)['ephemeris.frame']['status'],'DIFFERENT')
        self.assertIn('may be equivalent',r['framePolicy'])

    def test_invalid_values_do_not_compare_as_matching(self):
        for value in [True,0,-1,float('nan'),'6371']:
            with self.subTest(value=value):
                a=browser();a['modelAssumptions']['bodyRadiiKm']['earth']=value
                self.assertEqual(self.fields(compare(a,a))['radiusKm.earth']['status'],'UNKNOWN')
        a=browser();a['modelAssumptions']['ephemeris']['kernelHashStatus']='invalid'
        self.assertEqual(self.fields(compare(a,a))['ephemeris.kernelSha256']['status'],'UNKNOWN')
        a['modelAssumptions']['ephemeris']['kernelHashStatus']='provided-unverified'
        a['modelAssumptions']['ephemeris']['kernelSha256FromMetadata']={'test.bsp':'bad'}
        self.assertEqual(self.fields(compare(a,a))['ephemeris.kernelSha256']['status'],'UNKNOWN')

    def test_epoch_order_and_unzoned_timestamps_are_unknown(self):
        a=browser();a['timeGrid']['endExclusiveMs']=a['timeGrid']['startMs']
        self.assertIsNone(normalize(a)['fields']['time.startUtc'])
        p={'schema':PYTHON,'timeGrid':{'startUtc':'2026-11-14T00:00:00','endUtc':'2026-11-15T00:00:00Z'}}
        self.assertIsNone(normalize(p)['fields']['time.startUtc'])

    def test_unsupported_or_malformed_explicit_contract_is_an_error(self):
        for value in [[],{'report':2},{'modelAssumptions':3},{'modelAssumptions':{'x':1}},
                      {'schema':'lunar-python-model-assumptions-2'}]:
            with self.subTest(value=value), self.assertRaises(ValueError):normalize(value)

    def test_hash_case_is_not_a_false_mismatch(self):
        a=browser();b=copy.deepcopy(a)
        b['modelAssumptions']['ephemeris']['kernelSha256FromMetadata']['test.bsp']='A'*64
        self.assertEqual(self.fields(compare(a,b))['ephemeris.kernelSha256']['status'],'MATCH')

    def test_runtime_fingerprint_changes_are_not_treated_as_full_source_validation(self):
        a=browser();b=copy.deepcopy(a)
        a['terrainInputIdentity']={'schema':'lunar-runtime-height-source-1','status':'computed','sha256':'a'*64}
        b['terrainInputIdentity']={'schema':'lunar-runtime-height-source-1','status':'computed','sha256':'b'*64}
        self.assertEqual(self.fields(compare(a,b))['terrain.runtimeFingerprint']['status'],'DIFFERENT')
        self.assertEqual(compare(a,a)['status'],'INDETERMINATE')
        self.assertEqual(self.fields(compare(a,a))['terrain.identitySha256']['status'],'UNKNOWN')
        b['terrainInputIdentity']['status']='unavailable'
        self.assertEqual(self.fields(compare(a,b))['terrain.runtimeFingerprint']['status'],'UNKNOWN')

    def test_python_runtime_protocol_is_not_equated_to_browser_protocol(self):
        a=browser();a['terrainInputIdentity']={'schema':'lunar-runtime-height-source-1','status':'computed','sha256':'a'*64}
        p={'site':{'study':{'modelAssumptions':{'schema':PYTHON},
            'terrainInputIdentity':{'schema':'lunar-python-terrain-stack-1','status':'computed','sha256':'a'*64}}}}
        r=compare(a,p)
        self.assertEqual(self.fields(r)['terrain.runtimeFingerprint']['status'],'INCOMPARABLE')
        self.assertEqual(r['incomparableCount'],1)
        self.assertEqual(self.fields(compare(p,p))['terrain.runtimeFingerprint']['status'],'MATCH')
        q=copy.deepcopy(p);q['site']['study']['terrainInputIdentity']['sha256']='b'*64
        self.assertEqual(self.fields(compare(p,q))['terrain.runtimeFingerprint']['status'],'DIFFERENT')

    def test_cli_statuses_roundtrip_and_invalid_json(self):
        script=Path(__file__).with_name('compare_model_assumptions.py')
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);left=root/'a.json';right=root/'b.json';out=root/'out.json'
            left.write_text(json.dumps(browser()));right.write_text(json.dumps(browser()))
            def run():return subprocess.run([sys.executable,str(script),'--left',str(left),'--right',str(right),'--out',str(out)],capture_output=True,text=True)
            self.assertEqual(run().returncode,3)
            self.assertEqual(json.loads(out.read_text())['status'],'INDETERMINATE')
            self.assertEqual(json.loads(out.read_text())['inputs']['left']['sha256'],hashlib.sha256(left.read_bytes()).hexdigest())
            b=browser();b['modelAssumptions']['bodyRadiiKm']['earth']=6371
            right.write_text(json.dumps(b));self.assertEqual(run().returncode,2)
            right.write_text('{"bad":NaN}');self.assertEqual(run().returncode,1)
            self.assertEqual(json.loads(out.read_text())['status'],'INVALID_INPUT')

    def test_cli_refuses_to_overwrite_input_evidence(self):
        script=Path(__file__).with_name('compare_model_assumptions.py')
        with tempfile.TemporaryDirectory() as folder:
            p=Path(folder)/'source.json';source=json.dumps(browser());p.write_text(source)
            result=subprocess.run([sys.executable,str(script),'--left',str(p),'--right',str(p),
                '--out',str(p)],capture_output=True,text=True)
            self.assertEqual(result.returncode,1)
            self.assertEqual(p.read_text(),source)


if __name__=='__main__':unittest.main()
