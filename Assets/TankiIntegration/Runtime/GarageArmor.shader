Shader "Tanki/Garage Armor" {
 Properties {
  _MainTex ("Factory albedo", 2D) = "white" {}
  _BumpMap ("Panel normals", 2D) = "bump" {}
  _PaintMask ("Paint mask", 2D) = "white" {}
  _MetallicGlossMap ("Metal / smoothness", 2D) = "white" {}
  _OcclusionMap ("Surface occlusion", 2D) = "white" {}
  _EmissionMap ("Instrument lights", 2D) = "black" {}
  _PaintColor ("Factory steel", Color) = (.48,.53,.59,1)
  _Skin ("Equipped paint", 2D) = "white" {}
  _isSkin ("Equipped paint enabled", Float) = 0
  _Smoothness ("Clearcoat smoothness", Range(0,1)) = .75
  _LightStrength ("Instrument brightness", Range(0,3)) = 1.5
 }
 SubShader {
  Tags { "RenderType"="Opaque" }
  LOD 250
  CGPROGRAM
  #pragma surface surf Standard fullforwardshadows
  #pragma target 3.0
  sampler2D _MainTex, _BumpMap, _PaintMask, _MetallicGlossMap, _OcclusionMap, _EmissionMap, _Skin;
  #include "BattleFinish.cginc"
  fixed4 _PaintColor; half _Smoothness, _isSkin, _LightStrength;
  struct Input { float2 uv_MainTex; };
  void surf(Input IN, inout SurfaceOutputStandard o) {
   fixed4 base = tex2D(_MainTex, IN.uv_MainTex);
   half mask = tex2D(_OcclusionMap, IN.uv_MainTex).a * (1-tex2D(_PaintMask, IN.uv_MainTex).r);
   fixed3 paint = lerp(_PaintColor.rgb, tex2D(_Skin, IN.uv_MainTex*3).rgb, saturate(_isSkin));
   half wear = tex2D(_PaintMask, IN.uv_MainTex).r;
   half skin = saturate(_isSkin);
   // Retain baked seams, fasteners and wear; neutral steel replaces orange enamel.
   half luminance = dot(base.rgb, fixed3(.299,.587,.114));
   // Mipmapped surface detail avoids high-frequency analytic stripes shimmering in motion.
   half grain = (base.r-base.g)*.12;
   fixed3 steel = saturate((luminance*1.12+.045+grain)*fixed3(.83,.9,1));
   fixed3 painted = base.rgb * lerp(fixed3(1,1,1), paint*1.65, mask);
   o.Albedo = lerp(steel,painted,skin*mask*(1-saturate(wear)));
   o.Normal = UnpackNormal(tex2D(_BumpMap, IN.uv_MainTex));
   fixed4 metal = tex2D(_MetallicGlossMap, IN.uv_MainTex);
   // Keep exposed metal distinct from satin paint and dark running gear.
   half coating = skin*mask*(1-saturate(wear));
   // Leave a small diffuse contribution so bare plates remain readable in shadow.
   o.Metallic = lerp(.68+metal.r*.18,.18,coating);
   o.Smoothness = saturate(lerp(.32+metal.a*_Smoothness*.45+wear*.12,.28,coating)+grain);
   o.Occlusion = lerp(1,tex2D(_OcclusionMap,IN.uv_MainTex).g,.85);
   o.Emission = tex2D(_EmissionMap,IN.uv_MainTex).rgb*_LightStrength;
   BattleFinish(o);
   o.Alpha = 1;
  }
  ENDCG
 }
 FallBack "Standard"
}
