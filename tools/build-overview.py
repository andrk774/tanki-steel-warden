"""Build a labelled screenshot montage; this is not a gameplay recording.

Requires ffmpeg. Input: the actual local-build captures documented in README.
"""
from pathlib import Path
import shutil
import subprocess

root = Path(__file__).resolve().parents[1]
target = root / 'Assets/WebGLTemplates/TankiGarage/media'
target.mkdir(parents=True, exist_ok=True)
for name in ['garage', 'sandbox']:
    shutil.copyfile(root / f'docs/screenshots/{name}.png', target / f'{name}.png')
subprocess.run([
    'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y',
    '-loop', '1', '-framerate', '24', '-t', '6', '-i', str(target / 'garage.png'),
    '-loop', '1', '-framerate', '24', '-t', '8', '-i', str(target / 'sandbox.png'),
    '-filter_complex',
    '[0:v]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2,setsar=1,fade=t=in:d=0.4,fade=t=out:st=5.6:d=0.4[a];'
    '[1:v]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2,setsar=1,fade=t=in:d=0.4,fade=t=out:st=7.6:d=0.4[b];'
    '[a][b]concat=n=2:v=1:a=0[v]',
    '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '22',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(target / 'overview.mp4'),
], check=True)
print('Created 14-second screenshot montage and copied original captures.')
