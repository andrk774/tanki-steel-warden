Shader "Steel Warden/Frontier" {
 Properties {
  _Pavement ("Route tone and light",Vector)=(.18,.20,.21,0)
  _RoadPaint ("Stripe tone and heat",Vector)=(.77,.54,.18,0)
  _Route ("Lane width, axis, paint, erosion",Vector)=(4,0,.5,.2)
  _Weather("Surface detail",2D)="gray"{}
  _Contact("Contact shade",2D)="white"{}
  _Wet("Water",Float)=0
  _IceLane("Ice",Float)=0
  _Sand("Sand",Float)=0
  _Station("Station",Float)=0
 }
 SubShader {
  Tags { "RenderType"="Opaque" }
  CGPROGRAM
  #pragma surface surf Standard noforwardadd addshadow
  #pragma target 3.0
  #include "DistrictRoad.cginc"
  sampler2D _Weather,_Contact,_SWSlab,_SWCladding;
  half _Wet,_IceLane,_Sand,_Station;
  struct Input {float3 worldPos; float3 worldNormal; float4 color:COLOR;};
  void surf(Input IN,inout SurfaceOutputStandard o){
   float3 p=IN.worldPos;
   half3 n=abs(IN.worldNormal);
   // Pine needles are matte, with brighter edges facing the sky.
   #if !defined(UNITY_PASS_META)
   if(IN.color.g>IN.color.r*1.4 && IN.color.g>IN.color.b*1.18 && p.y>1.1 && IN.color.a<.015){
    half needles=tex2D(_Weather,(p.xz+p.y)*.32).g;
    o.Albedo=IN.color.rgb*(.56+needles*.76+.35*saturate(IN.worldNormal.y));
    o.Smoothness=.08;
    return;
   }
   #endif
   float2 face=float2(n.x>n.z?p.z:p.x,p.y);
   half horizontal=step(.65,n.y);
   float2 uv=lerp(face,p.xz,horizontal);
   half4 grain=tex2D(_Weather,uv*.19);
   half4 broad=tex2D(_Weather,(uv+uv.yx*float2(.58,-.58))*.031);
   half foot=1-smoothstep(0,1.8,p.y);
   // Limit markings to the ground. Preserve the physical bridge slats, painted
   // centre marks, trackside barriers and reflective strips just above it.
   half road=horizontal*(1-smoothstep(.025,.22,abs(p.y)));
   half asphalt=horizontal*step(abs(p.y),.004);
   half contact=lerp(1,tex2D(_Contact,p.xz/144+.5).r,road);
   half cavity=lerp(1-.35*foot,contact,horizontal);
   float2 seam=abs(frac(uv*float2(.25,.333))-.5);
   half fade=saturate(1-length(fwidth(uv))*1.6);
   half joint=smoothstep(.481,.5,max(seam.x,seam.y))*fade;
   half3 c=IN.color.rgb;
   half pattern=.5+.38*grain.r+.23*grain.g+.22*broad.r;
   half rain=smoothstep(.39,.7,broad.r*.7+grain.r*.3);
   half wet=_Wet*road*rain;
   half ice=_IceLane*road*saturate((14-abs(p.x))*.22);
   half streak=smoothstep(.84,.98,frac(uv.x*2))*(1-horizontal)*fade;
   half stone=_Route.w;
   half slabJoin=joint*(1-.78*stone);
   half dark=1-smoothstep(.045,.15,max(c.r,max(c.g,c.b)));
   half scuff=grain.b*stone;
   c*=pattern*(1-.32*slabJoin-.15*streak-.25*scuff);
   half3 snow=half3(.75,.83,.9)*(.8+.22*grain.g);
   half drift=smoothstep(.43,.63,broad.g*.6+grain.r*.25+.15*foot);
   // Packed slush follows both rail beds. Powder breaks up the wet specular lobe.
   half packedSnow=_Station*road*(1-smoothstep(.8,1.85,abs(abs(p.x)-2.1)));
   half powder=drift*horizontal*(_Station*.57+_IceLane*.88)*(1-.86*packedSnow);
   wet=saturate(wet+.31*packedSnow)*(1-.68*powder);
   c=lerp(c,snow,powder);
   c=lerp(c,half3(.21,.49,.67)*pattern,ice*.69);
   if(_Sand>.5){
    float band=sin(uv.y*7+3*broad.g+grain.r);
    c=IN.color.rgb*pattern*(.84+.14*band*fade+.19*broad.g);
   }
   if(_Station>.5 && road>.5){
    float track=abs(abs(p.x)-6.25);
    half marking=(1-smoothstep(.045,.115,track))*step(.23,frac(p.z/4))*fade;
    c=lerp(c,half3(.98,.57,.15),marking*.74);
    c*=1-.27*packedSnow;
   }
   half3 lights=0;
   if(asphalt>.5)
    c=DistrictRoad(c,p.xz,grain,broad,contact,fade,lights);
   // Water on the canal floor and incandescent vents under the basalt.
   // Reuse the existing displacement channels, including damp banks.
   if(p.y<-.25 && horizontal>.5){
    half ripple=tex2D(_Weather,p.xz*float2(.094,.41)+float2(.006,-.076)*_Time.y).r;
    half coast=smoothstep(5.45,6.06,abs(p.x)+.36*ripple);
    half3 bay=lerp(half3(.018,.086,.12),half3(.28,.64,.74),ripple*ripple*.50+.54*coast);
    half3 lava=lerp(half3(.25,.014,.005),half3(1,.34,.008),ripple*.66+grain.b);
    c=lerp(bay,lava,_RoadPaint.a);
    wet=.96*(1-_RoadPaint.a);
    lights=lava*_RoadPaint.a*(.65+ripple);
   }
   half3 pores=tex2D(_SWSlab,uv*.212).rgb;
   half3 siding=tex2D(_SWCladding,face*float2(.245,.288)).rgb;
   half painted=(1-horizontal)*(1-stone);
   half3 relief=lerp(pores,siding,painted);
   half rust=saturate((siding.r-siding.b)*3.75)*painted;
   half grit=lerp(.53,.51,painted);
   c*=clamp(.93+(relief.g-grit)*2.23,.39,1.69);
   c=lerp(c,half3(.226,.077,.028),rust*.72);
   if(horizontal<.5){
    // Gravity runoff, salt stains around the plinth and a thin reveal
    // along the top of each unpainted metal panel.
    half oxide=smoothstep(.49,.91,grain.a+.22*foot)*painted;
    half reveal=(1-smoothstep(.003,.016,abs(frac(uv.y*.333)-.031)))*fade;
    rust=max(rust,oxide*(1-dark));
    c*=1-.23*foot-.19*oxide+.24*reveal*painted;
    c=lerp(c,half3(.29,.14,.054),oxide*.32*(1-dark));
    half seamHeat=grain.b*saturate(1-p.y*.25);
    lights+=_RoadPaint.a*half3(1,.12,.005)*seamHeat;
   }
   o.Albedo=c*cavity*(1-.33*wet);
   o.Occlusion=cavity;
   o.Emission=lights+IN.color.rgb*IN.color.a*.76+wet*half3(.028,.05,.075)*contact;
   // No new texture reads. Rust scatters light, wet paint and ice preserve highlights.
   half enamel=painted*(1-rust);
   half finish=.14+relief.g*.16+.21*enamel;
   finish=lerp(finish,.11,max(rust,powder));
   half film=_Wet*enamel*rain*foot;
   o.Smoothness=lerp(finish,.86,max(max(ice,wet),film)*(1-.35*pores.r));
   o.Metallic=enamel*(.16+.18*grain.r);
  }
  ENDCG
 }
}
