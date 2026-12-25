"""Render the 120 x 72 metre tactical viewport directly from the Unity layouts."""
import re
import subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[2]/'Assets'
layouts=re.findall(r'new\[\]\{([0-9, -]+)\}',(root/'TankiIntegration/Editor/FrontierInstaller.cs').read_text().split('public static void Install')[0])
for name,layout in zip(['Aurora','Glacier'],layouts[13:15]):
    plan=[]
    def box(x,z,w,d,fill):
        plan.append(f"fill '#{fill}' rectangle {300+(x-w/2)*5},{180-(z+d/2)*5} {300+(x+w/2)*5},{180-(z-d/2)*5}")
    box(0,0,120,72,'315774' if name=='Aurora' else '37697e')
    for i in range(-6,7):
        box(10*i,0,.14,72,'548399')
        box(0,10*i,120,.14,'548399')
    box(0,0,12,72,'5486a2' if name=='Aurora' else '0e263a')
    if name=='Glacier':
        for z in [-32,0,32]:
            box(0,z,12,16 if z==0 else 14,'74b4cd')
            for x in range(-5,6): box(x,z,.14,16 if z==0 else 14,'284458')
    v=list(map(int,layout.split(',')))
    for s in [-1,1]:
        for side in [-1,1]:box(side*32.5,35*s,17,2.5,'bddde9')
        for x,z,w,d,h in zip(*[iter(v)]*5):
            box(s*x+.6,s*z-.8,w,d,'172b3c')
            box(s*x,s*z,w,d,'d6e8f3' if h>5 else '90b2c3')
            box(s*x,s*z,w-.8,d-.8,'669bb2')
            box(s*x,s*z+s*(d/2-.4),w*.69,.75,'fcb651')
        box(s*36,0,3,3,'ff8253' if s==1 else '5ff6ff')
    out=root/'WebGLTemplates/TankiGarage/media'/(name+'Battle-terrain.png')
    subprocess.run(["convert","-size","600x360","xc:white","-draw"," ".join(plan),"-depth","8","-strip",str(out)],check=True)
