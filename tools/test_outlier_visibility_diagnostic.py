import unittest
import numpy as np
from tools.outlier_visibility_diagnostic import any_disc,fraction

class DiscTests(unittest.TestCase):
    def test_explicit_radius_changes_a_grazing_disc_without_changing_vectors(self):
        # One analytic fixed site-relative direction, just below the limb threshold.
        angle=np.radians(-.95)
        centre=np.array([1737.402,0,0])+384400*np.array([np.sin(angle),np.cos(angle),0])
        ephem=np.zeros((1,8));ephem[0,4:7]=centre/np.linalg.norm(centre);ephem[0,7]=np.linalg.norm(centre)
        site={'lat':0,'lon':0};horizon=np.zeros(720)
        self.assertEqual(fraction(ephem,site,horizon,0,earth_radius_km=6371),0)
        self.assertEqual(fraction(ephem,site,horizon,0,earth_radius_km=6378.137),1)
        with self.assertRaises(ValueError):fraction(ephem,site,horizon,0,earth_radius_km=float('nan'))
    def test_flat_skyline_any_disc_boundary(self):
        np.testing.assert_array_equal(any_disc(np.zeros(720),[359.9,0,90,180],[-1.1,-1,-.9,0],1),[False,False,True,True])
    def test_wraparound_and_monotonic_higher_skyline(self):
        h=np.linspace(-1,1,720);az=np.array([-1,0,359,360,719]);el=np.full(5,.2)
        np.testing.assert_array_equal(any_disc(h,az,el,.9),any_disc(h,az%360,el,.9))
        self.assertTrue(np.all(~any_disc(h+5,az,el,.9)))
    def test_invalid_inputs_rejected(self):
        for h in [[0,float('nan')],[]]:
            with self.assertRaises(ValueError):any_disc(h,0,0,1)
        with self.assertRaises(ValueError):any_disc([0,0],0,0,1,120)

if __name__=='__main__':unittest.main()
