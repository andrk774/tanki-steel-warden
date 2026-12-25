"""Build a deterministic 16-frame fire and rolling smoke atlas for Resources."""
from pathlib import Path
from math import sin,cos,hypot,exp
import random
out=Path(__file__).resolve().parents[1]/'Assets/TankiIntegration/Runtime/Resources/ImpactSmoke.bytes'
rng=random.Random(107)
lobes=[(cos(i*2.4)*.42,sin(i*2.4)*.43,rng.uniform(.205,.34),rng.uniform(-1,1)) for i in range(11)]
def sat(v):return min(1,max(0,v))
def mix(a,b,t):return a*(1-t)+b*t
pixels=bytearray(192*192*4)
for f in range(16):
 t=f/15
 for y in range(1,47):
  for x in range(1,47):
   u,v=(x-23.5)/22,(y-23.5)/22
   r=hypot(u,v)
   height=exp(-3.8*r*r)
   for a,b,c,d in lobes:
    dx=u-a-.11*sin(t*4+d*4)
    dy=v-b-.14*cos(t*4+d*3)
    height+=.7*exp(-(dx*dx+dy*dy)/(c*c))
   edge=sin(16*u+sin(11*v+t*5))*cos(17*v-t*4)+.37*sin(28*u-21*v+t*9)
   density=sat(height*.86+.14*edge)
   hot=sat(1.5*height+.25*edge-2.25*t)
   light=sat(.48+.25*v+.09*edge)
   rgb=[mix(.12+.34*light,1,hot),mix(.105+.31*light,.23+.61*hot*hot,hot),mix(.1+.32*light,.045+.39*hot**6,hot)]
   alpha=sat((1-r)*4)*sat((density-.07)*1.55)*(1-t**1.8)
   k=4*((f//4*48+y)*192+f%4*48+x)
   pixels[k:k+4]=bytes(round(255*sat(ch)) for ch in [*rgb,alpha])
out.write_bytes(pixels)
