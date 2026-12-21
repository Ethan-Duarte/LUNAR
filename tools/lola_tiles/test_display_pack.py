"""Display format invariants. No source files or network required."""
import sys
from pathlib import Path
import tempfile
import unittest
import zlib
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from lola_tiles import display_pack as display, public_pack as native


class DisplayPack(unittest.TestCase):
    def test_coverage(self):
        self.assertEqual(len(display.expected_paths()),1596)
        present=np.zeros((90,180),np.int32)
        for level in display.PITCH:
            present.fill(0)
            for b in display.BANDS:
                if b['ppd']!=level:
                    continue
                n=256//level*b['stride']
                self.assertLessEqual(n*2,512)
                for i in range(b['count']):
                    present[b['top']:b['bottom'],n*i:n*i+n]+=1
            if level==256:
                self.assertTrue((present[45,:]==0).all())  # use native g/ at mid-latitudes
                self.assertTrue((present<=1).all())
            else:
                self.assertTrue((present==1).all())

    def test_cell_average(self):
        data=np.resize(np.array([-100,1,0,101],dtype='<i2'),(512,32))
        result=display.means(data,2,1)
        np.testing.assert_array_equal(result[0,:4],[-50,50,-50,50])

    def test_wrap(self):
        data=np.tile(np.arange(640,dtype='<i2'),(128,1))
        a,b=[native.unpack_dn(t) for t in display.pages(data,0,2)]
        self.assertEqual((a[1,0],a[1,-1],b[1,0],b[1,129]),(639,512,511,0))
        np.testing.assert_array_equal(b[-1],b[128])

    def test_integrity(self):
        raw=bytes(range(256))
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/"page"
            p.write_bytes(zlib.compress(raw))
            self.assertEqual(display.decode(p,len(raw),display.digest(raw)),raw)
            for bad in [zlib.compress(raw)+b"x",zlib.compress(raw[:-1]),zlib.compress(raw[::-1])]:
                p.write_bytes(bad)
                with self.assertRaises(ValueError):
                    display.decode(p,len(raw),display.digest(raw))

if __name__=="__main__":
    unittest.main()
