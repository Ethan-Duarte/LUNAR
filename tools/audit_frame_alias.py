"""Audit one FK's MOON_ME identity alias in a dedicated SPICE process.

Requires NumPy/SpiceyPy. Only the supplied FK is loaded, with an empty kernel pool.
Checks its hash against supplied ephemeris metadata, then checks the direct TK
alias and sampled transforms to that metadata's declared frame. This does not
test absolute lunar orientation, trajectory coverage or apparent sky geometry.
Exit 0: scoped audit PASS; 2: checked disagreement; 1: invalid input/runtime error.
"""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path
import re
import numpy as np

ALIAS = 'MOON_ME'
EPOCHS_ET = (0., 432000000., 864000000., 1609416000.)
IDENTITY_LIMIT = 1e-15


def audit(kernel, metadata, spice=None):
    """Uses/clears SPICE global state; call only in a dedicated diagnostic process."""
    kernel, metadata = Path(kernel), Path(metadata)
    raw = kernel.read_bytes()
    metadata_bytes = metadata.read_bytes()
    meta = json.loads(metadata_bytes)
    if not isinstance(meta, dict) or not isinstance(meta.get('kernel_sha256'), dict):
        raise ValueError('Ephemeris metadata must declare kernel_sha256')
    expected = meta['kernel_sha256'].get(kernel.name)
    if not isinstance(expected, str) or not re.fullmatch('[a-fA-F0-9]{64}', expected):
        raise ValueError('Missing or invalid SHA256 for the exact kernel filename')
    target = meta.get('frame')
    if not isinstance(target, str) or not target.strip():
        raise ValueError('Ephemeris metadata frame is missing')
    digest = hashlib.sha256(raw).hexdigest()
    report = {
        'schema': 'lunar-frame-alias-audit-1', 'aliasFrame': ALIAS,
        'targetFrame': target, 'kernelName': kernel.name,
        'kernelSha256': digest, 'expectedKernelSha256': expected.lower(),
        'ephemerisMetadataSha256': hashlib.sha256(metadata_bytes).hexdigest(),
        'scope': 'identity alias in this exact FK only; not absolute lunar orientation, ephemeris coverage, sky geometry or mission validation',
        'loadedKernelScope': 'only the supplied FK, starting from an empty kernel pool',
        'limitMaxAbsMatrixElementError': IDENTITY_LIMIT,
    }
    if digest != expected.lower():
        return {**report, 'status': 'FAIL', 'reason': 'Kernel bytes differ from supplied metadata; SPICE was not invoked'}
    if spice is None:
        import spiceypy as spice
    spice.kclear()
    try:
        spice.furnsh(str(kernel.resolve()))
        alias_id, target_id = int(spice.namfrm(ALIAS)), int(spice.namfrm(target))
        if not alias_id or not target_id:
            raise ValueError('Required frame name is not defined by the loaded FK')
        tk_matrix, relative_id = spice.tkfram(alias_id)
        tk_matrix = np.asarray(tk_matrix, dtype=float)
        if tk_matrix.shape != (3, 3) or not np.isfinite(tk_matrix).all():
            raise ValueError('SPICE returned an invalid TK matrix')
        tk_error = float(np.max(np.abs(tk_matrix - np.eye(3))))
        report.update(aliasFrameId=alias_id, targetFrameId=target_id,
                      tkRelativeFrameId=int(relative_id), tkMatrix=tk_matrix.tolist(),
                      tkMaxAbsIdentityError=tk_error,
                      spiceToolkitVersion=spice.tkvrsn('TOOLKIT'),
                      spiceWrapperVersion=getattr(spice, '__version__', None),
                      numpyVersion=np.__version__)
        rows = []
        for et in EPOCHS_ET:
            matrix = np.asarray(spice.pxform(ALIAS, target, et), dtype=float)
            if matrix.shape != (3, 3) or not np.isfinite(matrix).all():
                raise ValueError('SPICE returned an invalid frame transform')
            rows.append({'etSecondsPastJ2000Tdb': et,
                         'maxAbsIdentityError': float(np.max(np.abs(matrix - np.eye(3))))})
        report['transforms'] = rows
        passed = int(relative_id) == target_id and tk_error <= IDENTITY_LIMIT and all(
            row['maxAbsIdentityError'] <= IDENTITY_LIMIT for row in rows)
        report['status'] = 'PASS' if passed else 'FAIL'
        report['reason'] = ('Direct fixed identity alias and sampled transforms agree' if passed else
                            'Direct alias target or identity matrix disagrees')
        return report
    finally:
        spice.kclear()


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--kernel', type=Path, required=True)
    p.add_argument('--metadata', type=Path, required=True)
    p.add_argument('--out', type=Path, required=True)
    a = p.parse_args(argv)
    if a.out.resolve() in (a.kernel.resolve(), a.metadata.resolve()):
        p.exit(1, 'Output must not overwrite an input\n')
    try:
        report = audit(a.kernel, a.metadata)
        a.out.write_text(json.dumps(report, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    except Exception as exc:
        try:
            a.out.write_text(json.dumps({'schema': 'lunar-frame-alias-audit-1',
                'status': 'ERROR', 'error': str(exc)}, indent=2) + '\n', encoding='utf-8')
        except OSError:
            pass
        p.exit(1, str(exc) + '\n')
    print(report['status'] + ': ' + report['reason'])
    return 0 if report['status'] == 'PASS' else 2


if __name__ == '__main__':
    raise SystemExit(main())
