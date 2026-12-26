Shader "Steel Warden/Forge27" {
 Properties {
  _CullMode("Cull",Float)=2
  _MainTex("Albedo",2D)="white"{}
  _Skin("Livery",2D)="white"{}
  _isSkin("Custom",Float)=0
  _Series("Series", Float)=0
  _StripeColor("Stripe",Color)=(1,.45,.08,1)
  _FinishColor("Enamel",Color)=(.42,.48,.43,1)
  _Metal("Metal",Float)=0
  _Material35("Weathering profile",Float)=0
  _Wind("Sway",Float)=0
  _Beacon("Beacon",Float)=0
 }
 SubShader {
  Tags {"RenderType"="Opaque" "Queue"="Geometry"}
  Pass {
   Tags {"LightMode"="ForwardBase"}
   Cull [_CullMode]
   CGPROGRAM
   #pragma multi_compile_local __ STEEL_ARMOR
   #pragma vertex vert
   #pragma fragment frag
   #pragma multi_compile_fog
   #include "UnityCG.cginc"
   #include "Lighting.cginc"
   #include "../RebirthCoat.cginc"
   half _Series;half4 _StripeColor;
   sampler2D _MainTex,_Skin,_SWSlab,_SWAlloy;
   half _Material35;
   half4 _FinishColor;
   half _isSkin,_Metal,_Wind,_Beacon;
   half _BattleWear,_Wreck,_SpawnShield;
   float4 _SteelFlash;
   struct V {float4 pos:SV_POSITION;float2 uv:TEXCOORD0;half4 light:TEXCOORD1; half4 plate:TEXCOORD2; float3 dirtUV:TEXCOORD3; UNITY_FOG_COORDS(4)};
   V vert(appdata_full v) {
    V o;
    float3 w=mul(unity_ObjectToWorld,v.vertex).xyz;
    w.x+=_Wind*v.vertex.y*v.vertex.y*sin(w.x*.39+w.z*.25+_Time.y*1.75);
    o.pos=mul(UNITY_MATRIX_VP,float4(w,1));
    o.uv=v.texcoord.xy;
    o.dirtUV=float3(v.texcoord.xy*2.7,v.vertex.y);
    float3 n=UnityObjectToWorldNormal(v.normal);
    float3 d=normalize(_WorldSpaceCameraPos.xyz-w);
    float3 l=normalize(_WorldSpaceLightPos0.xyz+float3(.001,.01,.001));
    half ambient=lerp(1,v.color.r,v.color.a);
    o.plate=v.color;
    // Exposure to snowfall on upward faces. Do this once per vertex.
    o.dirtUV.z=v.vertex.y;
    #ifndef STEEL_ARMOR
     o.plate.g=saturate(1.62*n.y-.31+v.vertex.y*.28);
    #endif
    o.plate.rgb*=.94+.06*sin(v.vertex.z*97+v.vertex.x*33);
    half sun=saturate(dot(l,n));
    o.light.rgb=(half3(.30,.34,.40)+.15*n.y+_LightColor0.rgb*(.14+.72*sun))*ambient;
    float3 delta=_SteelFlash.xyz-w;
    o.light.rgb+=half3(1,.51,.16)*_SteelFlash.w*saturate(1-dot(delta,delta)*.035);
    #ifdef STEEL_ARMOR
    half3 env=reflect(-d,n);
    half horizon=smoothstep(-.17,.42,env.y);
    o.light.rgb+=lerp(half3(.05,.033,.018),half3(.074,.111,.15),horizon)*ambient;
    // Keep the ice horizon and warm reflected sun on different sides of the hull.
    half edge=1-saturate(dot(n,d));
    half iceBand=saturate(1.0h-abs(env.y-.065h)*6.0h);
    half warmSide=saturate(dot(env,l)*1.8h-.8h);
    o.light.rgb+=ambient*iceBand*iceBand*lerp(half3(.08,.17,.26),half3(.31,.18,.075),warmSide);
    half h=saturate(dot(n,normalize(l+d)));
    half h4=h*h*h*h;
    half shine=h4*h4;
    o.light.a=ambient*(shine*(.14+.43*shine*shine)*sun+.14*edge*edge);
    o.light.rgb+=half3(.10,.19,.31)*edge*edge;
    #else
    o.light.a=_Beacon*(.5+.5*sin(_Time.y*4));
    #endif
    UNITY_TRANSFER_FOG(o,o.pos);
    return o;
   }
   fixed4 frag(V i):SV_Target {
    half3 a=tex2D(_MainTex,i.uv).rgb;
    #ifdef STEEL_ARMOR
    a=lerp(i.plate.rgb,a,i.plate.a);
    half3 tint=lerp(_FinishColor.rgb*2,tex2D(_Skin,i.uv*2).rgb*1.8,_isSkin);
    a=saturate((a-.33)*1.13+.33);
    a=lerp(a,half3(.75,.86,.92)*(.48+a.g),.43*(1-_isSkin));
    a*=lerp(half3(1,1,1),tint,_Metal*(.28+.42*_isSkin));
    if(_Series>.5)a=lerp(a,painted38(_FinishColor.rgb,_StripeColor.rgb,i.uv,_Series)*(.65+a.g),.71);
    half dirt=saturate(_BattleWear*(1.17-a.g)+_Wreck);
    a=lerp(a,half3(.112,.073,.052)+a*.13,dirt*.88);
    i.light.a*=(1-dirt*.81)*saturate(.3+a.g*1.65);
    i.light.rgb+=half3(.08,.52,.68)*_SpawnShield;
    #else
    a=saturate((a-.35)*1.09+.35);
    #endif
    half3 fleck=tex2D(_SWAlloy,i.dirtUV.xy).rgb;
    half wear=clamp(.92+1.27*(fleck.g-.34),.54,1.39);
    #ifdef STEEL_ARMOR
     half scuff=smoothstep(.68,.94,fleck.b);
     a=lerp(a*wear,half3(.36,.42,.46),scuff*.52);
     // Silver edges catch the sun. Reuse the wear map, including on mobile.
     i.light.a*=lerp(.88h,1.38h,scuff);
     i.light.rgb+=half3(.018,.032,.05)*scuff*(1-dirt);
    #else
     half canopy=step(1.5,_Material35);
     half foot=1-smoothstep(.02,.33,i.dirtUV.z);
     half oxide=clamp(3.5*(fleck.r-fleck.b-.034),0,.48);
     half3 stone=tex2D(_SWSlab,i.dirtUV.xy*.68).rgb;
     half3 shell=a*lerp(wear,clamp(1.04+1.75*(stone.g-.53),.49,1.42),step(.5,_Material35));
     shell=lerp(shell,half3(.19,.069,.024),oxide*(.36+.64*foot));
     half3 leaf=a*half3(.81,1.09,.82)*(.77+.56*fleck.g);
     a=lerp(shell,leaf,canopy)*(1-.28*foot);
     half frost=i.plate.g*saturate(.46+stone.g-oxide);
     half3 snow=lerp(half3(.44,.61,.78),half3(.90,.94,.98),saturate(stone.g+.36*frost));
     half crust=saturate(1-abs(frost-.46)*5);
     a=lerp(a*half3(.83,.93,1.07),snow*(.8+.32*stone.g),frost);
     a*=1-.13*crust*(1-stone.r);
    #endif
    fixed4 col=fixed4(a*i.light.rgb+i.light.a*half3(.94,.96,1),1);
    UNITY_APPLY_FOG(i.fogCoord,col);
    return col;
   }
   ENDCG
  }
 }
}
