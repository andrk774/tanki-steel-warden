#ifndef SW_FINISH
#define SW_FINISH
#include "RebirthCoat.cginc"
half _Series;
fixed4 _FinishColor, _StripeColor, _LensColor;
float4 _Insignia;

half3 factoryCoat(half3 enamel, half3 iron, float2 uv)
{
    float2 grid = uv*94;
    float2 weave = frac(grid);
    half fiber = abs(weave.x-weave.y);
    half carbon = _Series>5.5 ? .81 + .33*fiber : 1;
    half3 finish = _Series>.5 ? _FinishColor.rgb*(.76+iron.g*1.65)*carbon : enamel;
    finish=painted38(finish,_StripeColor.rgb,uv,_Series);
    // Fine scratches follow the rolled steel grain. Distance filtering limits shimmer.
    float scratch = abs(frac(uv.x*15 + uv.y*57)-.5);
    half worn = (1-smoothstep(.003,.026,scratch))*smoothstep(.17,.36,iron.g);
    if(_Series>3.5 && _Series<4.5) finish = min(finish,.77)*.82;
    return lerp(finish,half3(.55,.59,.63),saturate(worn + smoothstep(.29,.49,iron.r)*.45));
}

half stroke(float2 p, float2 a, float2 b)
{
    float2 ab=b-a;
    float d=length(p-a-ab*saturate(dot(p-a,ab)/dot(ab,ab)));
    return 1-smoothstep(.052,.093,d);
}
half digit(float2 p, float v)
{
    float2 a=float2(-.2,.36), b=float2(.2,.36), c=float2(.2,0),d=float2(.2,-.36);
    half s=0;
    if(v!=1 && v!=4) s=max(s,stroke(p,a,b));
    if(v!=5 && v!=6) s=max(s,stroke(p,b,c));
    if(v!=2) s=max(s,stroke(p,c,d));
    if(v!=1 && v!=4 && v!=7) s=max(s,stroke(p,d,-b));
    if(v==0 || v==2 || v==6 || v==8) s=max(s,stroke(p,-b,-c));
    if(v!=1 && v!=2 && v!=3 && v!=7) s=max(s,stroke(p,-c,a));
    if(v!=0 && v!=1 && v!=7) s=max(s,stroke(p,-c,c));
    return s;
}
half3 insignia(float2 uv, float kind)
{
    float2 p=(uv-float2(.75,.75))/.476;
    half mask=0;
    if(kind<8.5 && _Insignia.x>0)
    {
        p.x=-p.x;
        float col=clamp(floor((p.x+.5)*3),0.,2.);
        float n=_Insignia.x-1;
        // WebGL may lower fmod to fract(n * .1) * 10. Keep exact integer segment tests.
        float whole=floor((n+.125)/(col<1?100.:col<2?10.:1.));
        float v=whole-10.*floor((whole+.125)*.1);
        mask=digit(float2((p.x*3-col+1)*.74,p.y),v);
    }
    if(kind>8.5 && kind<9.5 && _Insignia.y>0)
    {
        float2 q=float2(p.x,abs(p.y));
        if(_Insignia.y==1) mask=max(stroke(q,float2(-.33,.29),float2(0,0)),stroke(q,float2(0,.29),float2(.33,0)));
        else if(_Insignia.y==2) mask=step(abs(p.x-.48*p.y),.28)*step(abs(p.y),.38)*step(.05,abs(p.x-.48*p.y));
        else mask=max(stroke(p,float2(-.32,-.32),float2(.32,.32)),stroke(p,float2(-.32,.32),float2(.32,-.32)));
    }
    if(kind>9.5 && _Insignia.z>0)
    {
        float2 q=abs(p);
        if(_Insignia.z==1) mask=stroke(q,float2(0,.39),float2(.36,0));
        else if(_Insignia.z==2) mask=max(stroke(q,float2(.36,.24),float2(.12,0)),stroke(q,float2(0,.32),float2(0,0)));
        else mask=max(stroke(q,float2(0,.32),float2(0,0)),stroke(q,float2(.32,0),float2(0,0)));
    }
    return lerp(half3(.046,.061,.072),kind<8.5?half3(.95,.94,.86):_StripeColor.rgb,mask);
}
#endif
