"""Analytic numerical checks; not lunar validation."""
import math
import unittest
import numpy as np
from tools.polar_horizon_diagnostic import direction_to_xy,xy_to_direction,PolarRaster,trace,RADIUS_M as R

class DiagnosticTests(unittest.TestCase):
    def test_shifted_tile_preserves_projected_pixel_centres(self):
        raster=PolarRaster(np.array([[0,2],[4,6]],dtype='int16'),pixel_m=1,scale_m=.5,centre_xy_m=(2000,3000))
        self.assertAlmostEqual(float(raster.sample(xy_to_direction([2000,3000]))),1.5,places=9)
        self.assertAlmostEqual(float(raster.sample(xy_to_direction([1999.75,3000.25]))),.75,places=9)

    def test_explicit_distance_grid_is_used_and_validated(self):
        flat=lambda xyz:np.zeros(np.asarray(xyz).shape[:-1])
        result=trace(flat,-88,0,az_step_deg=90,max_range_m=1000,distances_m=[100,500,1000])
        self.assertEqual(result['distanceKm'],[1]*4)
        for distance in [[],[0,1],[2,1],[1001],[float('nan')]]:
            with self.subTest(distance=distance):
                with self.assertRaises(ValueError):trace(flat,-88,0,az_step_deg=90,max_range_m=1000,distances_m=distance)
    def test_projection_cardinals_and_roundtrip(self):
        pole=np.array([0,0,-1.]);np.testing.assert_allclose(direction_to_xy(pole),[0,0])
        lat=-89*math.pi/180
        rho=2*R*math.tan((math.pi/2+lat)/2)
        u=np.array([math.cos(lat),0,math.sin(lat)])
        np.testing.assert_allclose(direction_to_xy(u),[0,rho],atol=1e-9)
        for xy in [[0,0],[1000,2000],[-150000,70000],[300000,-300000]]:
            np.testing.assert_allclose(direction_to_xy(xy_to_direction(xy)),xy,atol=1e-9)

    def test_pixel_centres_and_bilinear_scale(self):
        raster=PolarRaster(np.array([[0,2],[4,6]],dtype='int16'),pixel_m=1,scale_m=.5)
        self.assertAlmostEqual(float(raster.sample(xy_to_direction([0,0]))),1.5)
        self.assertAlmostEqual(float(raster.sample(xy_to_direction([-.5,.5]))),0)
        self.assertAlmostEqual(float(raster.sample(xy_to_direction([.5,-.5]))),3)
        self.assertTrue(np.isnan(raster.sample(xy_to_direction([2,0]))))

    def test_flat_sphere_matches_analytic_depressed_horizon(self):
        flat=lambda xyz:np.zeros(np.asarray(xyz).shape[:-1])
        r=trace(flat,-88,20,az_step_deg=90,max_range_m=10000,range_step_m=10)
        expected=-math.degrees(math.acos(R/(R+2)))
        np.testing.assert_allclose(r['horizonDeg'],expected,atol=1e-6)

    def test_known_east_ridge_matches_line_of_sight_geometry(self):
        def ridge(xyz):
            xyz=np.asarray(xyz)
            return np.where((np.abs(xyz[...,1]-math.sin(1000/R))<1e-10)&(np.abs(xyz[...,2])<1e-10),100.,0.)
        r=trace(ridge,0,0,az_step_deg=90,max_range_m=2000,range_step_m=100)
        expected=math.degrees(math.atan2((R+100)*math.cos(1000/R)-(R+2),(R+100)*math.sin(1000/R)))
        self.assertAlmostEqual(r['horizonDeg'][1],expected,places=10)
        self.assertEqual(r['distanceKm'][1],1)

    def test_missing_terrain_and_invalid_grid_fail_closed(self):
        with self.assertRaises(ValueError):trace(lambda xyz:np.full(np.asarray(xyz).shape[:-1],np.nan),-88,0)
        for opts in [{'az_step_deg':7},{'range_step_m':0},{'height_m':-1},{'lat':float('nan')}]:
            q={'lat':-88,'lon':0,'az_step_deg':90,'max_range_m':1000};q.update(opts)
            with self.assertRaises(ValueError):trace(lambda xyz:np.zeros(np.asarray(xyz).shape[:-1]),**q)

if __name__=='__main__':unittest.main()
