Shader "Steel Warden/Zone" {
 Properties {
  _Pavement ("Route tone and light",Vector)=(.18,.20,.21,0)
  _RoadPaint ("Stripe tone and heat",Vector)=(.77,.54,.18,0)
  _Route ("Lane width, axis, paint, erosion",Vector)=(4,0,.5,.2)
  _Weather ("Stains, aggregate, fractures, runoff", 2D)="gray" {}
  _Contact ("Ground occlusion", 2D)="white" {}
  _Plant ("Power station", Float)=0
  _Wet ("Surface moisture", Float)=0
 }
 SubShader {
  Tags { "RenderType"="Opaque" }
  CGPROGRAM
  #pragma surface surf Standard noforwardadd addshadow
  #pragma target 3.0
  #include "DistrictRoad.cginc"
  sampler2D _Weather, _Contact,_SWSlab,_SWCladding;
  half _Plant, _Wet;
  struct Input { float3 worldPos; float3 worldNormal; float4 color:COLOR; };
  void surf(Input IN,inout SurfaceOutputStandard o){
   float3 p=IN.worldPos;
   float3 n=abs(IN.worldNormal);
   float2 face=float2(n.x>n.z?p.z:p.x,p.y);
   float2 uv=lerp(face,p.xz,step(.6,n.y));
   half4 m=tex2D(_Weather,uv*.095);
   half4 fine=tex2D(_Weather,uv*.34);
   half4 broad=tex2D(_Weather,(uv.yx+uv*float2(.7,-.7))*.028);
   half fade=saturate(1-length(fwidth(uv))*1.6);
   half shade=tex2D(_Contact,p.xz/144+.5).r;
   half damp=saturate((.57-broad.r)*3+m.r*.55);
   half3 c=IN.color.rgb;
   half wet=0;
   o.Smoothness=.22;
   if(p.y<-.3){
    // Ripples travel downstream, with foam along the concrete banks.
    half wave=tex2D(_Weather,p.xz*float2(.08,.41)+_Time.y*float2(.01,-.085)).r;
    half foam=smoothstep(5.45,6.1,abs(p.x)+wave*.48);
    c=lerp(half3(.012,.045,.047),half3(.105,.22,.21),wave*wave+foam*.64);
    o.Smoothness=.86;
    o.Emission=c*.19;
   }else if(p.y<.012 && n.y>.9){
    half fissure=max(m.b,fine.b*.32);
    half moss=saturate((.82-shade)*2.5+m.r*1.7-.9)*(1-.66*_Plant);
    c=lerp(half3(.105,.106,.097),half3(.084,.091,.098),_Plant);
    c*=.42+.57*m.r+.41*m.g+.48*fine.g;
    c=lerp(c,half3(.065,.093,.026)*(.55+m.g),moss);
    if(abs(p.y)<.004){
     half3 lights;
     c=DistrictRoad(c,p.xz,m,broad,shade,fade,lights);
     o.Emission=lights;
    }
    c*=shade*(1-.84*fissure);
    wet=_Wet*smoothstep(.35,.91,damp);
    half mud=saturate((abs(p.x)-28)*.25);
    c=lerp(c,half3(.18,.116,.065)*(.52+fine.g),mud*.64);
    o.Smoothness=.16+.13*fine.g+.55*wet+.09*mud;
   }else{
    half foot=1-smoothstep(0,2.1,p.y);
    half rust=smoothstep(.6,.9,m.a*.75+fine.r*.25+foot*.16);
    half damage=smoothstep(.57,.79,m.r*.65+fine.g*.35+foot*.22);
    half glass=1-smoothstep(.06,.18,max(c.r,max(c.g,c.b)));
    half ribs=abs(frac(face.x*.3333)-.5);
    half join=smoothstep(.48,.499,ribs)*(1-n.y);
    c*=.39+.46*m.r+.36*fine.g+.31*m.a;
    c=lerp(c,half3(.115,.084,.06)*(.5+fine.g),damage*.75);
    c=lerp(c,half3(.24,.057,.013)*(.45+m.g),rust*(.28+.63*_Plant));
    // Concrete pours and oxide bands on the power plant, flaking limewash
    // and algae on the footings of the abandoned residential blocks.
    half lift=smoothstep(.974,.999,frac(face.y*.333))*fade*(1-n.y);
    half salt=smoothstep(.58,.84,fine.a*.35+m.a*.65+.19*foot);
    c=lerp(c,lerp(half3(.14,.17,.074),half3(.33,.17,.064),_Plant),salt*.5*(1-glass));
    c*=1-.34*foot-.18*join-.21*lift-.49*m.b*(1-_Plant);
    o.Smoothness=lerp(.21,.69,glass)*(1-.72*rust);
    o.Metallic=_Plant*.26*(1-rust);
    o.Emission=c*IN.color.a*(1-damage)*.34;
   }
   half3 masonry=tex2D(_SWSlab,uv*.22).rgb;
   half3 sheeting=tex2D(_SWCladding,uv*float2(.245,.285)).rgb;
   half3 aggregate=lerp(masonry,sheeting,_Plant*(1-step(.65,n.y)));
   c*=clamp(1+(aggregate.g-.53)*2,.44,1.52);
   o.Albedo=saturate(c*half3(.97,1,1.08)*(1-.32*wet));
   o.Occlusion=.78+.22*m.r;
  }
  ENDCG
 }
 FallBack "Diffuse"
}
