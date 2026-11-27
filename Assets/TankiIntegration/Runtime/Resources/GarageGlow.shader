Shader "Hidden/Tanki/GarageGlow" {
 Properties { _MainTex("Image",2D)="white"{} _GlowTex("Glow",2D)="black"{} }
 SubShader {
 Cull Off ZWrite Off ZTest Always
 CGINCLUDE
 #include "UnityCG.cginc"
 sampler2D _MainTex, _GlowTex;
 float4 _Direction;
 half4 Extract(v2f_img i):SV_Target {
  half3 c=tex2D(_MainTex,i.uv).rgb;
  half brightness=max(c.r,max(c.g,c.b));
  return half4(c*saturate((brightness-.65)*2.5),1);
 }
 half4 Blur(v2f_img i):SV_Target {
  float2 d=_Direction.xy;
  return tex2D(_MainTex,i.uv)*.227027
    +(tex2D(_MainTex,i.uv+d*1.384615)+tex2D(_MainTex,i.uv-d*1.384615))*.316216
    +(tex2D(_MainTex,i.uv+d*3.230769)+tex2D(_MainTex,i.uv-d*3.230769))*.070270;
 }
 half4 Composite(v2f_img i):SV_Target {
  half3 c=tex2D(_MainTex,i.uv).rgb+tex2D(_GlowTex,i.uv).rgb*.32;
  float2 p=i.uv*2-1;
  c*=1-.1*saturate(dot(p,p)*.5);
  return half4(c,1);
 }
 ENDCG
 Pass { CGPROGRAM
 #pragma vertex vert_img
 #pragma fragment Extract
 ENDCG }
 Pass { CGPROGRAM
 #pragma vertex vert_img
 #pragma fragment Blur
 ENDCG }
 Pass { CGPROGRAM
 #pragma vertex vert_img
 #pragma fragment Composite
 ENDCG }
 }
 Fallback Off
}
