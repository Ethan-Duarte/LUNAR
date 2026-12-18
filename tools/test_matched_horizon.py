"""Tests the saved matched-input comparison, not independent lunar truth."""
import copy,json,unittest
from pathlib import Path
from tools.check_matched_horizon import compare

class MatchedTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixture=json.loads((Path(__file__).resolve().parents[1]/'development/evidence/run05/matched-input.json').read_text())
    def test_saved_production_tiles_and_independent_tracer_agree(self):
        self.assertEqual(compare(self.fixture)['status'],'PASS')
    def test_changed_production_skyline_is_not_hidden(self):
        changed=copy.deepcopy(self.fixture);changed['rows'][0]['horizonDeg'][0]+=1
        self.assertEqual(compare(changed)['status'],'FAIL')
    def test_mismatched_grid_or_observer_fails_closed(self):
        for key in ['grid','height']:
            changed=copy.deepcopy(self.fixture)
            if key=='grid':changed['distancesM'][0]=21
            else:changed['rows'][0]['observerHeightM']=0
            with self.assertRaises(ValueError):compare(changed)

if __name__=='__main__':unittest.main()
