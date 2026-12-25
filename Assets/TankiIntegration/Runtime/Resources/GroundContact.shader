Shader "Steel Warden/Ground contact" {
 SubShader {
  Tags { "Queue"="Transparent-30" "RenderType"="Transparent" "IgnoreProjector"="True" "DisableBatching"="True" }
  Pass {
   ZWrite Off
   Blend DstColor Zero
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #include "UnityCG.cginc"
   struct Varying { float4 pos:SV_POSITION; float2 p:TEXCOORD0; };
   Varying vert(float4 v:POSITION){
    Varying o;
    o.pos=UnityObjectToClipPos(v);
    o.p=v.xz;
    return o;
   }
   half4 frag(Varying i):SV_Target{
    float2 p=abs(i.p);
    half body=1-smoothstep(.46,1.0,length(max(p-float2(1.0,1.4),0)));
    half tracks=(1-smoothstep(.18,.57,abs(p.x-1.23)))*(1-smoothstep(1.4,2.28,p.y));
    return half4(1-.42*body-.29*tracks,1-.39*body-.28*tracks,1-.34*body-.26*tracks,1);
   }
   ENDCG
  }
 }
}
