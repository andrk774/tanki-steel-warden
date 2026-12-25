Shader "Steel Warden/Field metal" {
 Properties { _Road("Aggregate",2D)="white"{} }
 SubShader {
  Tags { "RenderType"="Opaque" }
  CGPROGRAM
  #pragma surface surf Lambert noforwardadd
  #pragma multi_compile_local __ STEEL_DECK
  sampler2D _Road;
  struct Input { float4 color : COLOR; float3 worldPos; };

  void surf(Input i,inout SurfaceOutput o) {
   o.Albedo=i.color.rgb;
   #ifdef STEEL_DECK
    half3 grain=tex2D(_Road,i.worldPos.xz*.11).rgb;
    half rough=grain.r*.76+grain.g*.7+grain.b*.33;
    half joint=1.0-smoothstep(.018,.052,abs(grain.g-.412));
    half puddle=smoothstep(.64,.88,grain.g);
    half3 sky=half3(.047,.065,.081)*puddle;
    o.Albedo*=1-.24*joint-.29*puddle;
    o.Albedo+=sky*(1-saturate(i.color.a*3));
    o.Albedo*=lerp(.23+rough*.74,1.0,saturate(i.color.a*2));
   #endif
   o.Emission=i.color.rgb*i.color.a*1.45;
   o.Alpha=1;
  }
  ENDCG
 }
}
