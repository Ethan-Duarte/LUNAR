"""Report decoded Python precision-stack identity; never cast to browser precision."""
from __future__ import annotations
import hashlib
import json
import math
import numpy as np

SCHEMA = 'lunar-python-terrain-stack-1'
CHUNK_BYTES = 1024 * 1024


def _numbers(values, length):
    out = [float(value) for value in values]
    if len(out) != length or not all(math.isfinite(v) for v in out):
        raise ValueError('Incomplete or non-finite terrain registration')
    return out


def _values(array):
    if not isinstance(array, np.ndarray) or array.ndim != 2 or not array.size:
        raise ValueError('Expected a nonempty two-dimensional terrain array')
    if array.dtype.kind != 'f' or array.dtype.itemsize != 8:
        raise ValueError('Precision terrain identity requires actual Float64 values')
    chunks = []
    finite = nan = infinity = 0
    for first in range(0, array.size, CHUNK_BYTES // 8):
        # flat slices preserve C logical order even for a non-contiguous view.
        data = np.array(array.flat[first:first + CHUNK_BYTES // 8], dtype='<f8', copy=True)
        missing = np.isnan(data)
        finite += int(np.isfinite(data).sum())
        nan += int(missing.sum())
        infinity += int(np.isinf(data).sum())
        data.view('<u8')[missing] = 0x7ff8000000000000
        chunks.append(hashlib.sha256(data.tobytes(order='C')).hexdigest())
    return {'encoding': 'float64-le; canonical NaN 0x7ff8000000000000; signed zero/infinities preserved',
            'shape': list(array.shape), 'chunkBytes': CHUNK_BYTES, 'elementCount': int(array.size),
            'finiteCount': finite, 'nanCount': nan, 'infinityCount': infinity, 'chunkSha256': chunks}


def terrain_input_identity(sampling):
    """Unknown samplers remain unknown. No caching, I/O reread or height mutation."""
    try:
        from .precision import RasterWindow, TerrainStack
        import pyproj
        import scipy
        if type(sampling) is TerrainStack:
            layers = sampling.layers
            selection = 'layers first-to-last; first finite value wins'
        elif type(sampling) is RasterWindow:
            layers = [sampling]
            selection = 'single RasterWindow'
        else:
            raise ValueError('Unsupported sampler; runtime terrain inputs unknown')
        if not layers or any(type(layer) is not RasterWindow for layer in layers):
            raise ValueError('Only nonempty stacks of exact RasterWindow samplers are supported')
        records = []
        for layer in layers:
            m = layer.metadata
            definition = layer.project.definition
            if not definition or definition.lower().startswith('unavailable'):
                raise ValueError('Projection operation definition unavailable')
            source = layer.project.source_crs
            target = layer.project.target_crs
            if source is None or target is None:
                raise ValueError('Projection CRS unavailable')
            values = _values(layer.values)
            window = _numbers(m['window'], 4)
            if window[2:] != [values['shape'][1], values['shape'][0]]:
                raise ValueError('Terrain window metadata/array shape mismatch')
            records.append({
                'inverseAffine': _numbers(tuple(layer.inverse), 9),
                'sourceCrsWkt': source.to_wkt(), 'targetCrsWkt': target.to_wkt(),
                'projectionDefinition': definition,
                'datasetCrsDeclaration': str(m['crs']),
                'datasetWindow': window,
                'datasetPixelM': _numbers(m['pixel_m'], 2),
                'datasetScaleOffset': _numbers([m['scale'], m['offset']], 2),
                'values': values,
            })
        manifest = {'schema': SCHEMA,
            'scope': 'decoded precision-stack inputs/registration; not original-file identity, absolute lunar-frame verification or scientific validation',
            'selectionPolicy': selection,
            'samplingPolicy': 'scipy map_coordinates; order=1, mode=constant, cval=NaN, prefilter=False; pixel-centre offset 0.5',
            'runtimeLibraries': {'pyproj': pyproj.__version__, 'proj': pyproj.proj_version_str, 'scipy': scipy.__version__},
            'layers': records}
        encoded = json.dumps(manifest, sort_keys=True, separators=(',', ':'), ensure_ascii=True,
                             allow_nan=False).encode('ascii')
        return {'schema': SCHEMA, 'status': 'computed', 'sha256': hashlib.sha256(encoded).hexdigest(),
                'manifest': manifest}
    except Exception as exc:
        return {'schema': SCHEMA, 'status': 'unavailable', 'sha256': None, 'reason': str(exc)}
