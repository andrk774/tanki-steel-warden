Shader "Steel Warden/Moving front" {
 Properties { _Cloud ("Cloud",Range(0,1))=0 _Horizon ("Haze",Color)=(.52,.67,.8,1) _SunDir ("Sun direction",Vector)=(0,1,0,0) }
 SubShader {
  Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
  Cull Off ZWrite Off
  Pass {
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #pragma multi_compile __ LOW_SKY
   #include "UnityCG.cginc"
   struct sky { float4 pos:SV_POSITION;float3 dir:TEXCOORD0; };
   float _Cloud;float4 _Horizon,_SunDir;
   sky vert(float4 p:POSITION){sky o;o.pos=UnityObjectToClipPos(p);o.dir=p.xyz;return o;}
   float hash21(float2 p){
    float3 t=frac(p.xyx*float3(.1031,.103,.0973));
    t+=dot(t,t.yzx+33.33);
    return frac((t.x+t.y)*t.z);
   }
   float noise2(float2 p){
    float2 a=floor(p),b=frac(p);b=b*b*(3-2*b);
    return lerp(lerp(hash21(a),hash21(a+float2(1,0)),b.x),
     lerp(hash21(a+float2(0,1)),hash21(a+1),b.x),b.y);
   }
   fixed4 frag(sky i):SV_Target {
    float3 d=normalize(i.dir);
    float h=saturate(d.y);
    float sun=saturate(dot(d,_SunDir.xyz));
    #if defined(LOW_SKY)
    // A single moving cloud layer, no procedural ridge passes.
    float density=noise2(d.xz*2.2/(h+.2)+_Time.y*float2(.017,.009));
    float cloud=smoothstep(.4,.82,density+_Cloud*.18);
    float3 zenith=_Horizon.rgb*float3(.17,.36,.71);
    float3 skyTint=lerp(_Horizon.rgb,zenith,sqrt(h));
    skyTint=lerp(skyTint,_Horizon.rgb*1.35,cloud*saturate(h*5)*.6);
    float ridge=noise2(d.xz*8)*.077+noise2(d.xz*31)*.04;
    skyTint=lerp(_Horizon.rgb*.68,skyTint,smoothstep(ridge-.005,ridge+.003,h));
    return fixed4(skyTint+float3(1,.69,.42)*(smoothstep(.983,1.,sun)+.23*pow(sun,17))*(1.-cloud),1);
    #else
    float2 uv=d.xz*2.8/(h+.14)+_Time.y*float2(.019,.008);
    float n=.56*noise2(uv)+.28*noise2(uv*2.12)+.16*noise2(uv*5.3+_Time.y*.02);
    float mask=smoothstep(.43-_Cloud*.23,.67-_Cloud*.22,n);
    float3 haze=_Horizon.rgb;
    float3 base=lerp(haze,haze*float3(.1,.35,.7),sqrt(h));
    float3 clouds=lerp(haze*1.8+.08,haze*.62,saturate(n+_Cloud*.35-.29));
    float3 col=lerp(base,clouds,mask)+float3(1,.76,.45)*(pow(sun,22)*.42+smoothstep(.998,.9997,sun))*(1-.89*mask);
    float ridge=noise2(d.xz*6)*.09+noise2(d.xz*34)*.034;
    col=lerp(haze,col,smoothstep(0,.135,h));
    col=lerp(haze*.69,col,smoothstep(ridge-.005,ridge+.003,h));
    col=lerp(haze*.45,col,smoothstep(ridge*.46-.005,ridge*.46+.004,h));
    return fixed4(col,1);
    #endif
   }
   ENDCG
  }
 }
}
