Shader "Tanki/Moving Tracks"
{
 Properties { _Color("Steel",Color)=(.17,.19,.2,1) _LeftOffset("Left belt",Float)=0 _RightOffset("Right belt",Float)=0 }
 SubShader {
  Tags {"RenderType"="Opaque"}
  CGPROGRAM
  #pragma surface surf Standard vertex:vert fullforwardshadows addshadow
  #pragma target 3.0
  struct Input {float2 beltUV;float side;};
  half4 _Color;float _LeftOffset,_RightOffset;
  float4x4 _TrackToHull;
  float4 _CornerTravel;
  void vert(inout appdata_full v,out Input o){
   UNITY_INITIALIZE_OUTPUT(Input,o);
   float3 hull=mul(_TrackToHull,v.vertex).xyz;
   o.beltUV=v.texcoord.xy;
   o.side=step(0,hull.x);
   float2 ends=lerp(_CornerTravel.xy,_CornerTravel.zw,o.side);
   float lift=lerp(ends.x,ends.y,saturate(.5+hull.z/3.1));
   v.vertex.xyz+=mul((float3x3)unity_WorldToObject,float3(0,lift,0));
  }
  void surf(Input i,inout SurfaceOutputStandard o){
   float phase=frac((i.beltUV.x-lerp(_LeftOffset,_RightOffset,i.side))*3);
   float rib=smoothstep(.08,.15,phase)*(1-smoothstep(.67,.75,phase));
   float edge=1-smoothstep(.37,.48,abs(frac(i.beltUV.y)-.5));
   float fade=1-smoothstep(.12,.5,fwidth(i.beltUV.x)*3);
   float bevel=(smoothstep(.06,.13,phase)*(1-smoothstep(.13,.2,phase)))*fade;
   rib=lerp(.6,rib,fade);
   float dirt=(1-rib)*.35;
   o.Albedo=lerp(_Color.rgb*lerp(.35,1.35,rib)*lerp(.6,1,edge),float3(.27,.23,.17),dirt);
   o.Albedo+=bevel*float3(.13,.14,.15);
   o.Metallic=lerp(.68,.2,dirt)+bevel*.24;o.Smoothness=lerp(.08,.28,rib)+.28*bevel;o.Occlusion=lerp(.5,1,rib);o.Alpha=1;
  }
  ENDCG
 }
 FallBack "Standard"
}
