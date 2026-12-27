Shader "Steel Warden/Practice ground" {
 Properties {
  [HideInInspector] _TerrainHolesTexture ("Terrain holes",2D)="white" {}
  _Verge ("Meadow",2D)="white" {}
  _Track ("Track",2D)="gray" {}
  _RangeOrigin ("Arrival",Vector)=(0,0,0,0)
  _Ridge ("Highland",Float)=0
 }
 SubShader {
  Tags { "RenderType"="Opaque" "Queue"="Geometry-100" "TerrainCompatible"="True" }
  CGPROGRAM
  #include "../../Shaders/Verge.cginc"
  #pragma surface surf Standard noforwardadd addshadow
  #pragma target 3.0
  sampler2D _TerrainHolesTexture,_Verge,_Track,_SWSlab;
  float4 _RangeOrigin;
  half _Ridge;
  struct Input {float2 uv_TerrainHolesTexture; float3 worldPos; float3 worldNormal;};

  void surf(Input IN,inout SurfaceOutputStandard o){
   clip(tex2D(_TerrainHolesTexture,IN.uv_TerrainHolesTexture).r-.5);
   float2 p=IN.worldPos.xz-_RangeOrigin.xy;
   half slope=saturate((.97-IN.worldNormal.y)*3);
   half3 grass=tex2D(_Verge,(p+float2(.37,-.37)*p.yx)*.087).rgb;
   half3 rock=tex2D(_Track,(p+IN.worldPos.y*.37)*.126).rgb;
   half3 dust=tex2D(_SWSlab,p*.19).rgb;
   half patchy=tex2D(_SWSlab,(p.yx+p*float2(-.52,.52))*.024).g;
   half tone=saturate((patchy-.23)*1.68);
   half3 straw=lerp(half3(.43,.27,.12),half3(.83,.6,.28),tone);
   half3 baseTint=lerp(half3(.66,.96,.81),half3(1.38,1.18,.84),tone);
   half3 meadow=(grass+half3(.013,.015,.025))*baseTint;
   meadow=lerp(meadow,straw*(.25+dust.g),_Ridge*.62);
   float bend=sin(p.x*.047)*saturate((abs(p.x)-12)*.04);
   float axis=abs(p.y-(2+_Ridge*5)*bend);
   float dist=min(axis,abs(p.x-37));
   half loose=(dust.g-.53)*.91+(patchy-.5)*2.6;
   half lane=1-smoothstep(3.72,4.52,dist+loose);
   half tires=1-smoothstep(.25,.65,abs(dist-1.49+loose*.086));
   half3 aggregate=rock*lerp(half3(.94,1,1.12),half3(1.13,1,.86),_Ridge);
   half3 c=lerp(meadow,aggregate,max(lane,slope));
   c*=clamp(.96+1.65*(dust.g-.53),.57,1.35)*(1-.23*tires);
   half clarity=saturate(1-length(fwidth(p)));
   c=WardenVerge(c,lane,dust.g,clarity*(1-slope));
   // Worn runway edges on the paved course. Only smooth ruts on the ridge.
   half edge=1-smoothstep(.046,.15,abs(dist-3.42));
   half paint=edge*smoothstep(.36,.63,dust.g)*clarity;
   c=lerp(c,half3(.89,.55,.12),paint*(1-_Ridge)*(1-slope));
   o.Albedo=c;
   o.Smoothness=.11+.28*lane*(1-_Ridge)*tone;
   o.Alpha=1;
  }
  ENDCG
 }
 FallBack "Diffuse"
}
