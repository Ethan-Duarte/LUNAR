"""Offline regressions. No terrain data, credentials or external libraries needed."""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import fetch_lola as f


class Reply(io.BytesIO):
    def __init__(self, body, status=206, interval='bytes 0-2/8'):
        super().__init__(body)
        self.status = status
        self.headers = {'Content-Range': interval}
        self.url = f.BASE + 'sample.img'


class DownloaderTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.content = b'abcdefgh'
        self.tile = f.Tile('tiny', 1, 0, 2, 0, 2,
                           {'image_md5': hashlib.md5(self.content, usedforsecurity=False).hexdigest()})
        self.image = self.folder / 'tiny.IMG'
        self.part = self.folder / 'tiny.IMG.part'
        self.catalog = json.loads(f.CATALOG.read_text(encoding='utf8'))

    def test_complete_global_grids(self):
        seen = set()
        for ppd, side in f.SIZES.items():
            tiles = list(f.tiles(ppd, self.catalog))
            self.assertEqual(len(tiles), side**2)
            self.assertEqual(sum(t.size for t in tiles), 360 * 180 * 2 * ppd**2)
            for t in tiles:
                self.assertNotIn(t.name, seen)
                seen.add(t.name)
                self.assertRegex(t.pin['label_md5'], r'^[a-f0-9]{32}$')
                self.assertRegex(t.pin['image_md5'], r'^[a-f0-9]{32}$')
        self.assertEqual(seen, set(self.catalog['products']))

    def test_retries_truncation_and_ignored_ranges(self):
        responses = [Reply(b'abc', 200), Reply(b'abc', interval='bytes 2-4/8'),
                     Reply(b'ab'), Reply(b'abc')]
        with patch.object(f.urllib.request, 'urlopen', side_effect=responses) as fetch, \
                patch.object(f.time, 'sleep'), contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(f.get(f.BASE + 'sample.img', 0, 3, 8), b'abc')
            self.assertEqual(fetch.call_count, 4)

    def test_refuses_unexpected_destination(self):
        reply = Reply(b'abc')
        reply.url = 'https://example.org'
        with patch.object(f.urllib.request, 'urlopen', return_value=reply), self.assertRaises(ValueError):
            f.get(f.BASE + 'sample.img', 0, 3, 8)

    def interrupt(self):
        with patch.object(f, 'get', side_effect=[self.content[:3], KeyboardInterrupt()]):
            with self.assertRaises(KeyboardInterrupt):
                f.transfer(self.folder, self.tile, f.inspect(self.folder, self.tile), 3)
        self.assertFalse(self.image.exists())
        self.assertEqual(self.part.read_bytes(), b'abc')

    def test_resume_ignores_uncommitted_tail_and_allows_new_block_size(self):
        self.interrupt()
        with self.part.open('ab') as partial:
            partial.write(b'X')
        with patch.object(f, 'get', side_effect=[b'defg', b'h']) as fetch:
            got = f.transfer(self.folder, self.tile, f.inspect(self.folder, self.tile), 4)
        self.assertEqual(fetch.call_args_list[0].args[1:], (3, 7, 8))
        self.assertEqual(self.image.read_bytes(), self.content)
        self.assertEqual(got, hashlib.sha256(self.content).hexdigest())
        self.assertFalse(self.part.exists())
        self.assertEqual(f.inspect(self.folder, self.tile)[0], 8)

    def test_rejects_changed_verified_prefix(self):
        self.interrupt()
        self.part.write_bytes(b'Abc')
        with self.assertRaises(ValueError):
            f.inspect(self.folder, self.tile)

    def test_rejects_same_size_corrupt_cache(self):
        self.image.write_bytes(b'zzzzzzzz')
        with self.assertRaises(ValueError):
            f.inspect(self.folder, self.tile)
        self.assertEqual(self.image.read_bytes(), b'zzzzzzzz')

    def test_rejects_wrong_payload_before_rename(self):
        with patch.object(f, 'get', return_value=b'zzzzzzzz'), self.assertRaises(ValueError):
            f.transfer(self.folder, self.tile, f.inspect(self.folder, self.tile), 8)
        self.assertFalse(self.image.exists())

    def test_dry_run_performs_no_download_and_no_writes(self):
        args = f.argparse.Namespace(ppd=64, out=self.folder, dry_run=True, verify_only=False)
        with patch.object(f, 'get', side_effect=AssertionError), \
                patch.object(f.shutil, 'disk_usage', return_value=f.argparse.Namespace(free=2**30)):
            f.run(args)
        self.assertFalse(list(self.folder.iterdir()))

    def test_disk_check_stops_before_network(self):
        args = f.argparse.Namespace(ppd=512, out=self.folder, dry_run=False, verify_only=False)
        with patch.object(f, 'get', side_effect=AssertionError), \
                patch.object(f.shutil, 'disk_usage', return_value=f.argparse.Namespace(free=2**20)), \
                self.assertRaisesRegex(ValueError, 'Insufficient'):
            f.run(args)
        self.assertFalse(list(self.folder.iterdir()))

    def test_label_contract_rejects_mislabeled_product(self):
        product = next(f.tiles(4, self.catalog))
        with self.assertRaisesRegex(ValueError, 'PRODUCT_ID'):
            f.parse_label(b'PDS_VERSION_ID = PDS3\nDATA_SET_ID = LRO-L-LOLA-4-GDR-V1.0\n'
                          b'PRODUCT_ID = LDEM_64\n', product)


if __name__ == '__main__':
    unittest.main()
