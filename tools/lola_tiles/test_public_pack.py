"""Regression tests for public packaging, including guards on upload contents."""
import os
from pathlib import Path
import sys
import tempfile
import unittest
import zlib

import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import public_setup as setup
from lola_tiles import public_pack as p


class Pack(unittest.TestCase):
    def test_wrap_and_reset(self):
        dn=np.resize(np.array([-32768,32767,1,-1,0],np.int16),(514,514))
        np.testing.assert_array_equal(p.unpack_dn(p.pack_dn(dn)),dn)

    def test_bounds_include_edges(self):
        dn=np.zeros((514,514),np.int16)
        dn[0,0]=-87
        dn[17,17]=123
        dn[513,513]=-9
        bounds=p.extrema(dn)
        self.assertEqual(bounds.shape,(2,32,32))
        self.assertEqual(bounds[0,0,0],-87)
        self.assertEqual(bounds[0,31,31],-9)
        self.assertTrue(np.all(bounds[1,:2,:2]==123))

    def test_no_foreign_files(self):
        with tempfile.TemporaryDirectory() as d:
            here=Path(d)
            (here/"receipt.json").write_text("private")
            with self.assertRaisesRegex(ValueError,"Unexpected file"):
                setup.examine(here,{},incomplete=True)

    def test_corruption(self):
        wire=bytes(102400)
        index=bytearray(setup.INDEX_SIZE)
        start=16+32*p.NATIVE
        index[start:start+32]=bytes.fromhex(setup.sha(wire))
        self.assertEqual(setup.verify_block(zlib.compress(wire),"b",0,index),wire)
        for bad in (zlib.compress(wire)+b"abc",zlib.compress(wire[:-1]),zlib.compress(b"a"*102400)):
            with self.assertRaises(ValueError):
                setup.verify_block(bad,"b",0,index)
        with self.assertRaises(ValueError):
            setup.index_ok(index)

    @unittest.skipUnless(os.getenv("LUNAR_LOLA_DATA"),"Point LUNAR_LOLA_DATA at the verified grid")
    def test_real_gutters(self):
        grid=p.dem.Grid.open(os.environ["LUNAR_LOLA_DATA"],quick=True)
        maps={key:np.memmap(f,mode="r",dtype="<i2",shape=p.dem.SHAPE) for key,(f,_) in grid.files.items()}
        for k in (0,179,44*180+89,45*180+90,6750,16199):
            r,c=divmod(k,180)
            slab=p.slab(maps,k)
            for i in range(2):
                for j in range(2):
                    tile=np.frombuffer(grid.tile(256,2*c+j,2*r+i),"<i2").reshape(258,258)
                    np.testing.assert_array_equal(slab[256*i:256*i+258,256*j:256*j+258],tile)


if __name__=="__main__":
    unittest.main()
