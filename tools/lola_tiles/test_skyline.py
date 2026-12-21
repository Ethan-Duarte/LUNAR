"""Fast independent geometry tests. The full-data path is opt-in."""
from pathlib import Path
import math
import os
import sys
import unittest
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from native_skyline import trace, calculate, interpolate, ROWS, COLS, RADIUS
from pyramid import Grid


class SkyTests(unittest.TestCase):
    def test_polar_completion_and_wrap(self):
        maps = {(i,j):np.broadcast_to(np.int16(10*i+4*j),(ROWS,COLS))
                for i in [0,1] for j in [0,1]}
        # All four quadrant samples at the intersection are equally weighted.
        self.assertEqual(interpolate(maps,0.,0.),3.5)
        self.assertEqual(interpolate(maps,0.,-180.),3.5)
        for axis,pred in [(90,1.),(-90,6.)]:
            actual = interpolate(maps,axis,np.arange(-540.,540.))
            np.testing.assert_allclose(actual,pred)
        self.assertAlmostEqual(interpolate(maps,90-.25/256,1.),.5)
        self.assertAlmostEqual(interpolate(maps,90-.5/256,1.),0.)

    def test_analytic_sphere(self):
        result=trace(-80.,180.,2.,lambda lat,lon:np.zeros_like(lat))
        theoretical=math.degrees(-math.acos(RADIUS/(RADIUS+2.)))
        self.assertEqual(result['perBearing'],2202)
        np.testing.assert_allclose(result['elevDeg'],theoretical,atol=1.e-6)
        np.testing.assert_allclose(result['distKm'],math.sqrt(4.*RADIUS)/1000,atol=.011)

    def test_enu(self):
        east=trace(0.,0.,2.,lambda lat,lon:np.where((lon>.16)&(lon<.22),300.,0.))
        self.assertGreater(east['elevDeg'][180],3.)
        self.assertLess(east['elevDeg'][540],0.)

    def test_rejects_bad_queries_before_reading_grid(self):
        for a,b,c in [(91,0,2),(0,0,-1),(0,float("nan"),0),(0,0,1001)]:
            with self.assertRaises(ValueError):
                calculate(None,a,b,c)

    @unittest.skipUnless(os.environ.get("LUNAR_LOLA_DATA"),"full grid optional")
    def test_production_wrap(self):
        grid=Grid.open(os.environ["LUNAR_LOLA_DATA"],True)
        p=calculate(grid,0,0,2)
        self.assertEqual(p['hM'],-718.75)
        q=calculate(grid,10,180,2)
        r=calculate(grid,10,-180,2)
        self.assertEqual(q['hM'],3926.875)
        np.testing.assert_allclose(q['elevDeg'],r['elevDeg'],atol=1.e-9)
        a=calculate(grid,90,0,2)
        b=calculate(grid,90,90,2)
        self.assertAlmostEqual(a['hM'],b['hM'])
        self.assertGreater(a["polarCapSamples"],0)
        # At north pole the meridian rotates the bearing labels by 90 degrees.
        np.testing.assert_allclose(a['elevDeg'],np.roll(b['elevDeg'],-180),atol=2.e-7)


if __name__ == '__main__':
    unittest.main()
