Shader "Steel Warden/Forge27" {
 Properties {
  _CullMode("Cull",Float)=2
  _MainTex("Albedo",2D)="white"{}
  _Skin("Livery",2D)="white"{}
  _isSkin("Custom",Float)=0
  _FinishColor("Enamel",Color)=(.42,.48,.43,1)
  _Metal("Metal",Float)=0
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
   sampler2D _MainTex,_Skin;
   half4 _FinishColor;
   half _isSkin,_Metal,_Wind,_Beacon;
   half _BattleWear,_Wreck,_SpawnShield;
   float4 _SteelFlash;
   struct V {float4 pos:SV_POSITION;float2 uv:TEXCOORD0;half4 light:TEXCOORD1; half4 plate:TEXCOORD2; UNITY_FOG_COORDS(3)};
   V vert(appdata_full v) {
    V o;
    float3 w=mul(unity_ObjectToWorld,v.vertex).xyz;
    w.x+=_Wind*v.vertex.y*v.vertex.y*sin(w.x*.39+w.z*.25+_Time.y*1.75);
    o.pos=mul(UNITY_MATRIX_VP,float4(w,1));
    o.uv=v.texcoord.xy;
    float3 n=UnityObjectToWorldNormal(v.normal);
    float3 d=normalize(_WorldSpaceCameraPos.xyz-w);
    float3 l=normalize(_WorldSpaceLightPos0.xyz+float3(.001,.01,.001));
    half ambient=lerp(1,v.color.r,v.color.a);
    o.plate=v.color;
    o.plate.rgb*=.94+.06*sin(v.vertex.z*97+v.vertex.x*33);
    half sun=saturate(dot(l,n));
    o.light.rgb=(half3(.30,.34,.40)+.15*n.y+_LightColor0.rgb*(.14+.72*sun))*ambient;
    float3 delta=_SteelFlash.xyz-w;
    o.light.rgb+=half3(1,.51,.16)*_SteelFlash.w*saturate(1-dot(delta,delta)*.035);
    #ifdef STEEL_ARMOR
    half3 env=reflect(-d,n);
    half horizon=smoothstep(-.17,.42,env.y);
    o.light.rgb+=lerp(half3(.05,.033,.018),half3(.074,.111,.15),horizon)*ambient;
    half edge=1-saturate(dot(n,d));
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
    a*=lerp(half3(1,1,1),tint,_Metal*(.28+.42*_isSkin));
    half dirt=saturate(_BattleWear*(1.17-a.g)+_Wreck);
    a=lerp(a,half3(.112,.073,.052)+a*.13,dirt*.88);
    i.light.a*=(1-dirt*.81)*saturate(.3+a.g*1.65);
    i.light.rgb+=half3(.08,.52,.68)*_SpawnShield;
    #else
    a=saturate((a-.35)*1.09+.35);
    #endif
    fixed4 col=fixed4(a*i.light.rgb+i.light.a*half3(.94,.96,1),1);
    UNITY_APPLY_FOG(i.fogCoord,col);
    return col;
   }
   ENDCG
  }
 }
}
