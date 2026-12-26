Shader "Steel Warden/Vanguard" {
 Properties {
  _Charge36("Charge indicators",Float)=3
  _Skin("Livery",2D)="white"{}
  _isSkin("Livery active",Float)=0
  _Series("Finish number",Float)=0
  _FinishColor("Enamel",Color)=(.39,.45,.3,1)
  _LensColor("Lens",Color)=(.38,.9,1,1)
  _StripeColor("Identification",Color)=(1,.68,.16,1)
  _PaintColor("Crew",Color)=(1,1,1,1)
 }
 SubShader {
  Tags { "RenderType"="Opaque" "DisableBatching"="True" }
  Pass {
   Tags { "LightMode"="ForwardBase" }
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #pragma multi_compile_fog
   #include "UnityCG.cginc"
   #include "RebirthCoat.cginc"
   #include "Lighting.cginc"
   sampler2D _Skin,_SWLacquer,_SWAlloy;
   half4 _FinishColor,_StripeColor,_LensColor,_PaintColor;
   half _WardenThermal, _Charge36;
   half _Series,_isSkin,_BattleWear,_Wreck,_SpawnShield;
   float4 _SteelFlash;
   struct V {
    float4 pos:SV_POSITION; half4 paint:COLOR; half4 lit:TEXCOORD0;
    float2 uv:TEXCOORD1; float2 surfaceUV:TEXCOORD2; UNITY_FOG_COORDS(3)
   };
   V vert(appdata_full v) {
    V o;
    float3 w=mul(unity_ObjectToWorld,v.vertex).xyz;
    o.pos=UnityObjectToClipPos(v.vertex);
    half3 n=UnityObjectToWorldNormal(v.normal);
    half3 view=normalize(_WorldSpaceCameraPos-w);
    half3 sun=normalize(_WorldSpaceLightPos0.xyz+float3(.001,.01,.001));
    half key=saturate(dot(sun,n));
    half rim=1-saturate(dot(n,view));
    half spec=saturate(dot(normalize(view+sun),n));
    half s=spec*spec; s=s*s; s=s*s; s=s*s;
    float3 delta=_SteelFlash.xyz-w;
    o.lit.rgb=half3(.48,.55,.66)+n.y*.26+_LightColor0.rgb*key*.65;
    o.lit.rgb+=half3(1,.53,.23)*_SteelFlash.w*saturate(1-dot(delta,delta)*.035);
    o.lit.a=.28*s*s+.13*rim*rim;
    o.uv=(v.vertex.xz+v.vertex.y*float2(.38,.8))*.55;
    float3 a=abs(v.normal);
    o.surfaceUV=(a.y>.64?v.vertex.xz:a.z>a.x?v.vertex.xy:v.vertex.zy)*.56;
    o.paint=v.color;
    // Transmit lamp charge from the vertex stage, no animated point lights.
    half tag=v.color.a*255;
    if(tag>10 && tag<50){
     half ready=step(tag,14*_Charge36+3);
     o.paint.rgb=lerp(half3(.075,.12,.16),half3(.06,.93,1),ready);
     o.paint.a=.333;
    }
    if(tag>210)o.paint.rgb*=.79+.21*saturate(n.y+.22);
    UNITY_TRANSFER_FOG(o,o.pos);
    return o;
   }
   fixed4 frag(V i):SV_Target {
    half3 base=i.paint.rgb;
    half tag=i.paint.a;
    half armor=step(.84,tag);
    half lamp=step(.21,tag)*(1-step(.48,tag));
    half stripe=step(.49,tag)*(1-armor);
    #ifndef UNITY_COLORSPACE_GAMMA
     base=GammaToLinearSpace(base);
    #endif
    half3 enamel=lerp(base,_FinishColor.rgb,step(.5,_Series));
    enamel=painted38(enamel,_StripeColor.rgb,i.surfaceUV,_Series);
    half3 grain=tex2D(_SWLacquer,i.surfaceUV).rgb;
    half3 alloy=tex2D(_SWAlloy,i.surfaceUV*1.45).rgb;
    half chip=smoothstep(.4,.61,grain.b);
    half oxidized=saturate((grain.r-grain.g-.063)*5.6);
    if(_isSkin>.5)enamel=tex2D(_Skin,i.uv).rgb;
    enamel*=clamp(.93+(grain.g-.42)*2.95,.31,1.84);
    enamel=lerp(enamel,half3(.19,.075,.026),oxidized*.84);
    enamel=lerp(enamel,half3(.37,.405,.44)*(.55+alloy.r),chip);
    base*=clamp(.37+1.57*alloy,.37,1.6);
    base=lerp(base,enamel*_PaintColor.rgb,armor);
    base=lerp(base,_StripeColor.rgb,stripe*step(.5,_Series));
    half dirt=saturate(_BattleWear*.8+_Wreck);
    half3 rgb=base*i.lit.rgb+half3(.65,.83,1)*i.lit.a*(.28+.35*armor+.24*chip)*(.58+alloy.g);
    rgb=lerp(rgb,lerp(base,_LensColor.rgb,step(.45,base.b))*1.69,lamp);
    rgb+=half3(.65,.21,.035)*stripe*saturate(1-_Charge36*.5);
    rgb=lerp(rgb,half3(.024,.019,.016)+rgb*.14,dirt);
    rgb=lerp(rgb,half3(.98,.3,.08)*(1-.82*_Wreck),_WardenThermal);
    rgb+=half3(.02,.29,.43)*_SpawnShield;
    fixed4 col=fixed4(rgb,1);
    UNITY_APPLY_FOG(i.fogCoord,col);
    return col;
   }
   ENDCG
  }
 }
}
