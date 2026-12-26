#ifndef WARDEN_REBIRTH_COAT
#define WARDEN_REBIRTH_COAT
// Procedural decals. Use the existing body coordinates, no texture or pass per finish.
half3 painted38(half3 colour,half3 band,float2 uv,half series)
{
    if(series<6.5)return colour;
    float2 p=uv*3.4;
    float swatchLine=p.x+.63*p.y;
    float width=max(.01,fwidth(swatchLine));
    half fade=1-smoothstep(.16,.49,width);
    half ink;
    if(series<7.5){
        // Glacier: staggered ice plates with a narrow contrasting seam.
        float2 cell=floor(float2(swatchLine*2,p.y*4));
        ink=step(.64,frac(cell.x*.375+cell.y*.625))*.56;
        ink+=.36*step(.92,frac(swatchLine));
    }else if(series<8.5){
        // Caldera: double racing chevrons.
        float chevron=abs(frac(p.x*.7)-.5)*.92+p.y;
        float y=frac(chevron);
        ink=(1-smoothstep(.125,.16,y))+.52*step(.2,y)*(1-smoothstep(.23,.27,y));
    }else{
        // Pulsar: animated traces using one shared time uniform.
        float rail=frac(swatchLine+floor(p.y*2)*.25);
        ink=step(.79,rail)*(.55+.42*sin(6.28*(p.y-_Time.y*.31)));
        ink+=.35*step(.94,frac(p.y*2));
    }
    return lerp(colour,band,saturate(ink)*fade);
}
#endif
