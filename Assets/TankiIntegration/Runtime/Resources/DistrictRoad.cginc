#ifndef STEEL_DISTRICT_ROAD
#define STEEL_DISTRICT_ROAD
#include "../../Shaders/Verge.cginc"
// Linear colour plus emission strength, molten rock and lane geometry.
half4 _Pavement, _RoadPaint, _Route;

// One world-space stencil for road colour, worn shoulders and double track
// beds. No polygons just above the ground and no extra samples or decals.
half3 DistrictRoad(half3 substrate,float2 xz,half4 grain,half4 broad,
                   half shade,half detail,out half3 lights)
{
    float2 a=abs(xz);
    // The yard shuttle lane passes both lines of starts. The central
    // crossing is continuous wherever there is a deck below the vehicle.
    float along=min(abs(a.x-_Route.y),abs(a.x-59));
    float across=min(a.y,abs(a.y-43));
    float dist=min(along,across);
    float run=along<across?xz.y:xz.x;
    float edge=dist-_Route.x;
    half ragged=(grain.g-.5)*.66+(broad.r-.43)*1.8;
    half bed=1-smoothstep(-.56,.55,edge+ragged*(.3+_Route.w));
    half rut=1-smoothstep(.26,.68,abs(dist-1.64+ragged*.16));
    half worn=smoothstep(.19,.63,grain.r*.68+broad.g*.32);
    half crack=saturate(grain.b*(1.1-.65*_Route.w));
    half3 pavement=_Pavement.rgb*(.50+.62*grain.g+.51*broad.r);
    pavement*=1-.19*rut-.56*crack;
    half3 col=lerp(substrate,pavement,bed*(.88-.18*_Route.w));
    col=WardenVerge(col,bed,grain.g,detail);
    // Sparse diagonal hatch beside loading areas; don't draw through junctions.
    half border=1-smoothstep(.055,.15,abs(edge));
    half hatch=step(.60,frac(run*.67+edge*.72))*step(.21,edge)*step(edge,1.04)
              *step(.79,frac(run*.053));
    half paint=saturate(border+hatch)*worn*_Route.z*detail*smoothstep(.48,.92,shade);
    col=lerp(col,_RoadPaint.rgb,paint*.88);
    lights=_Pavement.a*_RoadPaint.rgb*paint;
    return col;
}
#endif
