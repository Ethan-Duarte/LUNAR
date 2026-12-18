import math
import unittest
from tools.audit_ephemeris_records import minimum_segment_norm

class SegmentAuditTests(unittest.TestCase):
    def test_constant_and_orthogonal_directions(self):
        self.assertEqual(minimum_segment_norm((1,0,0),(1,0,0)),(1,0))
        norm, fraction = minimum_segment_norm((1,0,0),(0,1,0))
        self.assertAlmostEqual(norm, math.sqrt(.5));self.assertEqual(fraction,.5)
    def test_antipodal_and_unequal_scales(self):
        self.assertEqual(minimum_segment_norm((1,0,0),(-1,0,0)),(0,.5))
        norm, fraction = minimum_segment_norm((1,0,0),(-2,0,0))
        self.assertEqual(norm,0);self.assertAlmostEqual(fraction,1/3)
    def test_minimum_at_endpoint(self):
        self.assertEqual(minimum_segment_norm((1,0,0),(2,0,0)),(1,0))
