"""Deterministic, tileable linear material channels for ZoneSurface. Requires numpy and scipy."""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

def generate():
    size = 512
    rng = np.random.default_rng(1986)
    y, x = np.mgrid[:size, :size]
    def noise(n):
        return map_coordinates(rng.normal(size=(n, n)), [y*n/size, x*n/size], mode="grid-wrap")
    stains = noise(4)*.6 + noise(13)*.35 + noise(51)*.22 + noise(137)*.17
    grit = rng.normal(size=x.shape)
    # Warp periodic cell boundaries, interrupt fractures where the substrate is solid.
    u = x + noise(8)*10 + noise(40)*2 + noise(163)*.9
    v = y + noise(8)*10 + noise(40)*2 + noise(163)*.9
    cells = cKDTree(rng.random((51,2))*size, boxsize=size)
    dist = cells.query(np.stack([u,v],axis=-1)%size,k=2)[0]
    cracks = np.clip(1.9-(dist[:,:,1]-dist[:,:,0])*.73,0,1)*np.clip(.48+noise(6)*.72,0,1)
    streaks = gaussian_filter(grit,(18,1.2),mode="wrap")
    channels = np.stack([.5+stains*.27, .5+grit*.18, cracks, .5+streaks*3+stains*.18],axis=-1)
    target = Path(__file__).resolve().parents[1]/'Assets/TankiIntegration/Runtime/Resources/ZoneWeather.bytes'
    target.write_bytes(np.rint(channels.clip(0,1)*255).astype('uint8').tobytes())

if __name__ == '__main__':
    generate()
