Shader "Steel Warden/Frontier" {
 SubShader {
  Tags { "RenderType"="Opaque" }
  CGPROGRAM
  #pragma surface surf Standard noforwardadd
  #pragma target 3.0
  float _Wet,_IceLane,_Sand;
  struct Input {float3 worldPos;float4 color:COLOR;};
  float grit(float2 p){
   float3 q=frac(p.xyx*float3(.1031,.11369,.13787));
   q+=dot(q,q.yzx+19.19);
   return frac((q.x+q.y)*q.z);
  }
  void surf(Input IN,inout SurfaceOutputStandard o){
   float2 p=IN.worldPos.xz+IN.worldPos.y*float2(.73,1.1);
   // Fade subpixel gravel to its mean at range. No new texture samples.
   half grain=.0475+(grit(floor(p*9))-.5)*.095*saturate(1-length(fwidth(p))*4)+grit(floor(p*.8))*.04;
   float2 uv=abs(frac(p/4)-.5);
   float seam=smoothstep(.487,.5,max(uv.x,uv.y))*saturate(1-length(fwidth(p)));
   half verge=saturate((abs(IN.worldPos.x)-34)/9)*saturate(1-abs(IN.worldPos.y)*3)*_Sand;
   grain+=verge*(.09+.055*sin(p.y*3+sin(p.x)));
   o.Albedo=IN.color.rgb*(.74+grain-.12*seam);
   o.Emission=IN.color.rgb*IN.color.a*1.8;
   float wet=_Wet*(1-smoothstep(.04,.3,abs(IN.worldPos.y)));
   half ice=_IceLane*saturate((14-abs(IN.worldPos.x))*.25)*(1-smoothstep(.05,.35,abs(IN.worldPos.y)));
   o.Albedo=lerp(o.Albedo,half3(.36,.61,.76)*(.88+grain),ice*.67);
   o.Smoothness=lerp(lerp(.18+grain,.78,wet),.88,ice);
  }
  ENDCG
 }
}
