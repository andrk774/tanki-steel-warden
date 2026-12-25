"""Bake directional occlusion for SW29 meshes. Read the unmodified v35 revision once.
The normals, indexed geometry, material tags and UVs do not change.
"""
from pathlib import Path
import struct, subprocess, sys
import numpy as np

root = Path(__file__).resolve().parents[2]
folder = Path('Assets/TankiIntegration/Runtime/Resources/Forge27')

def bake(data):
    assert data[:4] == b'SW29'
    p = 8 + struct.unpack_from('<I', data, 4)[0]
    for _ in range(3):
        n, k = struct.unpack_from('<II', data, p)
        xyz = np.frombuffer(data, '<i2', n * 8, p + 8).reshape(n, 8) / 32767.
        ao = np.frombuffer(data, 'u1', n, p + 8 + n * 16)
        painted = ao >= 149
        # Overcast sky, reflected snow and directional shelter under ledges.
        h = (xyz[:, 1] - xyz[:, 1].min()) / np.ptp(xyz[:, 1])
        sky = np.clip(.48 + .48 * xyz[:, 4] + .1 * xyz[:, 3], 0, 1)
        exposure = .81 + .11 * h + .15 * sky
        ao[painted] = np.clip(np.rint(ao[painted] * exposure[painted]), 149, 255)
        p += 8 + n * 17 + k * 2
    assert p == len(data)
    return data

if __name__ == '__main__':
    for path in sorted(folder.glob('p*.bytes')):
        src = subprocess.check_output(['git','show',sys.argv[1]+':'+path.as_posix()], cwd=root)
        result = bake(bytearray(src))
        assert result != src
        (root / path).write_bytes(result)
        print(path.stem, len(src))
