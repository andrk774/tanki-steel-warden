Shader "Steel Warden/Frontier" {
 Properties {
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
  sampler2D _Weather,_Contact,_SWSlab,_SWCladding;
  half _Wet,_IceLane,_Sand,_Station;
  struct Input {float3 worldPos; float3 worldNormal; float4 color:COLOR;};
  void surf(Input IN,inout SurfaceOutputStandard o){
   float3 p=IN.worldPos;
   half3 n=abs(IN.worldNormal);
   float2 face=float2(n.x>n.z?p.z:p.x,p.y);
   half horizontal=step(.65,n.y);
   float2 uv=lerp(face,p.xz,horizontal);
   half4 grain=tex2D(_Weather,uv*.19);
   half4 broad=tex2D(_Weather,(uv+uv.yx*float2(.58,-.58))*.031);
   half foot=1-smoothstep(0,1.8,p.y);
   half road=horizontal*(1-smoothstep(.025,.22,abs(p.y)));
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
   c*=pattern*(1-.29*joint-.19*streak);
   half3 snow=half3(.75,.83,.9)*(.8+.22*grain.g);
   half drift=smoothstep(.43,.63,broad.g*.6+grain.r*.25+.15*foot);
   c=lerp(c,snow,drift*horizontal*(_Station*.57+_IceLane*.88));
   c=lerp(c,half3(.21,.49,.67)*pattern,ice*.69);
   if(_Sand>.5){
    float band=sin(uv.y*7+3*broad.g+grain.r);
    c=IN.color.rgb*pattern*(.84+.14*band*fade+.19*broad.g);
   }
   if(_Station>.5 && road>.5){
    float track=abs(abs(p.x)-6.25);
    half marking=(1-smoothstep(.045,.115,track))*step(.23,frac(p.z/4))*fade;
    c=lerp(c,half3(.98,.57,.15),marking*.74);
    c*=1-.27*(1-smoothstep(.8,1.85,abs(abs(p.x)-2.1)));
   }
   half3 pores=tex2D(_SWSlab,uv*.212).rgb;
   half3 siding=tex2D(_SWCladding,face*float2(.245,.288)).rgb;
   half painted=(1-horizontal)*(1-_Sand);
   half3 relief=lerp(pores,siding,painted);
   half rust=saturate((siding.r-siding.b)*3.75)*painted;
   half grit=lerp(.53,.51,painted);
   c*=clamp(.93+(relief.g-grit)*2.23,.39,1.69);
   c=lerp(c,half3(.226,.077,.028),rust*.72);
   c*=1-.12*foot*(1-horizontal);
   o.Albedo=c*cavity*(1-.33*wet);
   o.Occlusion=cavity;
   o.Emission=IN.color.rgb*IN.color.a*.76+wet*half3(.028,.05,.075)*contact;
   o.Smoothness=lerp(.14+relief.g*.16,.82,max(ice,wet)*(1-.4*pores.r));
   o.Metallic=(1-horizontal)*.16*(1-_Sand);
  }
  ENDCG
 }
}
