"""Exercise the independent solar quadrature and contact-bracketing controls."""
from unittest import TestCase, main

import numpy as np
from compare import bracket, dark_runs, visible


class NumericalControls(TestCase):
    def test_flat_horizon_and_seam(self):
        sky = np.array([0.,359.99,90.,0.]), np.array([0.,0.,1.,-1.]), np.full(4,.25)
        for strips in [15,101]:
            np.testing.assert_allclose(visible(sky,np.zeros(720),strips),[.5,.5,1.,0.],atol=1e-12)

    def test_dark_at_boundaries(self):
        self.assertEqual(dark_runs(np.array([0.,0.,.25,1.,0.])),[(0,2),(4,5)])
        self.assertEqual(dark_runs(np.ones(10)),[])

    def test_contact_window(self):
        times = np.arange(4)
        part = np.array([1.,0.,0.,1.])
        self.assertEqual(bracket(part,times,1.5)["sampledHours"],2)
        self.assertIsNone(bracket(part,times,3.))
        with self.assertRaisesRegex(ValueError,"too narrow"):
            bracket(np.array([0.,0.,0.,1.]),times,1.5)


if __name__ == "__main__":
    main()
