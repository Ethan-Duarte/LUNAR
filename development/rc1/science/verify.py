"""Offline checks of saved evidence. No raster downloads, no simulation."""
import hashlib
import json
from datetime import datetime
from pathlib import Path
from unittest import TestCase, main

HERE = Path(__file__).resolve().parent
REF = json.loads((HERE / "../../evidence/run44/polar-illumination.json").read_text())
RESULT = json.loads((HERE / "comparison.json").read_text())
RAW = json.loads((HERE / "browser.json").read_text())


class ReceiptTests(TestCase):
    def test_inputs(self):
        self.assertEqual(RESULT["tableSha256"], REF["ephemSha256"])
        self.assertEqual(RESULT["skylineFileSha256"], hashlib.sha256((HERE / "browser.json").read_bytes()).hexdigest())
        files = sorted((HERE / "ranges").glob("*.json"))
        self.assertEqual(len(files),3)
        for path in files:
            info = json.loads(path.read_text())
            self.assertEqual(RESULT["inputSha256"][path.stem+" (window)"], info["nativeWindowDataSha256"])
            self.assertEqual(info["nativeWindow"], [13600,15000,1700,1500])

    def test_browser_numpy_and_baseline(self):
        for saved, raw, reference in zip(RESULT["sites"],RAW,REF["rows"][:2],strict=True):
            self.assertEqual([saved["lat"], saved["lon"]], [reference["lat"], reference["lon"]])
            for pair in [("browser",raw),("browserNativePatch",raw["nativePatch"])]:
                row, profile = saved[pair[0]],pair[1]
                self.assertEqual(len(profile["horizonDeg"]),720)
                self.assertAlmostEqual(row["meanDiscPct"],profile["stats"][0],delta=1e-8)
                self.assertAlmostEqual(row["anySunPct"],profile["stats"][1],delta=1e-8)
                self.assertEqual(row["longestEvents"][0]["hours"],profile["stats"][2])
            for a,b in zip(raw["stats"],reference["modeled"],strict=True):
                self.assertAlmostEqual(a,b,delta=1e-8)
            self.assertEqual([(n["dx"],n["dy"]) for n in raw["neighbours"]],[(-20,0),(20,0),(0,-20),(0,20)])

    def test_timing(self):
        for site in RESULT["sites"]:
            for row in site.values():
                if not isinstance(row,dict) or "longestEvents" not in row:
                    continue
                for event in row["longestEvents"]:
                    duration = datetime.fromisoformat(event["firstLight"])-datetime.fromisoformat(event["firstDark"])
                    self.assertEqual(duration.total_seconds(),3600*event["hours"])
                if "siteCheck" in row:
                    check = row["siteCheck"]
                    for key in ["spkcpo15","interpolated15","interpolated101"]:
                        self.assertEqual(check[key]["darkIntervals"], check["spkcpo101"]["darkIntervals"])

    def test_c2_diagnostic(self):
        c1,c2 = RESULT["sites"]
        for site, expected in [(c1,[113,113]),(c2,[230,164])]:
            self.assertEqual([site[k]["longestEvents"][0]["hours"] for k in ("browser","browserNativePatch")],expected)
        self.assertEqual(c2["browserNativePatch"]["inRun44Gap"]["litSamples"],8)
        self.assertEqual([n["stats"][2] for n in c2["browserNativePatchNeighbours"]],[164,170,230,165])
        for key in ["PDS20","PDS60","PGDA20","PGDA80"]:
            self.assertEqual(c2[key]["longestEvents"][0]["hours"],c2[key+"Refined"]["longestEvents"][0]["hours"])


if __name__ == "__main__":
    main()
