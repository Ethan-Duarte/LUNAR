"""Software checks of the gate; synthetic PASS controls are not observations."""
import copy
import json
from pathlib import Path
import unittest
from tools.check_earth_holdout import check, metrics, main
from contextlib import redirect_stdout
from io import StringIO
import tempfile

ROOT=Path(__file__).resolve().parents[1]

class HoldoutContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report=json.loads((ROOT/'qa/earth_holdout_cross_engine.json').read_text())
        cls.points=json.loads((ROOT/'engine/reports/validation_v091/maps.json').read_text())['points']
        cls.ephem=(ROOT/'qa/holdout_ephem.bin').read_bytes()

    def test_analytic_statistics(self):
        self.assertAlmostEqual(metrics([0, .04])['bias'], .02)
        self.assertAlmostEqual(metrics([0, .04])['rms'], .04/2**.5)

    def test_complete_report_preserves_all_acceptance_points(self):
        value=check(self.report,self.points,self.ephem)
        self.assertEqual([r['points'] for r in value['results']],[185,185])

    def test_synthetic_perfect_predictions_pass_without_trusting_status_labels(self):
        report=copy.deepcopy(self.report)
        for group in report['results']:
            for row in group['rows']:
                row['predicted']=row['reference'];row['error']=0
            group['rms']=group['bias']=0
            group['status']='deliberately ignored text'
        self.assertEqual(check(report,self.points,self.ephem)['status'],'PASS')

    def test_false_pass_label_cannot_hide_failed_numerics(self):
        report=copy.deepcopy(self.report)
        for group in report['results']:
            for row in group['rows']:
                row['predicted']=1 if row['reference']<=.5 else 0
                row['error']=row['predicted']-row['reference']
            group.update(metrics([r['error'] for r in group['rows']]))
            group['status']='PASS_RMS_AND_BIAS'
        self.assertEqual(check(report,self.points,self.ephem)['status'],'FAIL')

    def test_cli_exit_codes_for_synthetic_pass_failure_and_invalid_input(self):
        with tempfile.TemporaryDirectory() as td:
            path=Path(td)/'report.json'
            failed=copy.deepcopy(self.report)
            for group in failed['results']:
                for row in group['rows']:
                    row['predicted']=1 if row['reference']<=.5 else 0
                    row['error']=row['predicted']-row['reference']
                group.update(metrics([r['error'] for r in group['rows']]))
            passed=copy.deepcopy(failed)
            for group in passed['results']:
                for row in group['rows']:
                    row['predicted']=row['reference'];row['error']=0
                group.update(rms=0,bias=0)
            for report,expected in [(passed,0),(failed,2),({},1),([],1)]:
                path.write_text(json.dumps(report))
                with redirect_stdout(StringIO()):code=main(['--report',str(path)])
                self.assertEqual(code,expected)

    def test_changed_inputs_fail_closed(self):
        mutations=[lambda r:r['limits'].update(rms=.3),
                   lambda r:r['results'][0]['rows'][0].update(index=False),
                   lambda r:r.update(observer_m=0),
                   lambda r:r['results'].pop(),
                   lambda r:r['results'][0]['rows'].pop(),
                   lambda r:r['results'][0]['rows'].__setitem__(0,r['results'][0]['rows'][1]),
                   lambda r:r['results'][0]['rows'][0].update(reference=.9),
                   lambda r:r['results'][0]['rows'][0].update(lat=0),
                   lambda r:r['results'][0]['rows'][0].update(predicted=float('nan')),
                   lambda r:r['results'][0]['rows'][0].update(predicted=2),
                   lambda r:r['results'][0]['rows'][0].update(error=.9),
                   lambda r:r['results'][0].update(rms=0)]
        for mutation in mutations:
            report=copy.deepcopy(self.report);mutation(report)
            with self.subTest(mutation=mutation):
                with self.assertRaises(ValueError):check(report,self.points,self.ephem)

    def test_changed_reference_or_ephemeris_fails_closed(self):
        points=copy.deepcopy(self.points);points[0]['pixel'][0]+=1
        with self.assertRaises(ValueError):check(self.report,points,self.ephem)
        with self.assertRaises(ValueError):check(self.report,self.points,self.ephem[:-1])

if __name__=='__main__':unittest.main()
