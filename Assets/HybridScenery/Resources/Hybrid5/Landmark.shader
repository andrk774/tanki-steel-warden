Shader "HybridScenery/Landmark"
{
 Properties { _MainTex ("Paint", 2D) = "white" {} }
 SubShader
 {
  Tags { "RenderType"="Opaque" }
  Pass
  {
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #pragma multi_compile_instancing
   #pragma multi_compile_fog
   #include "UnityCG.cginc"
   struct app { float4 pos:POSITION; half3 normal:NORMAL; float2 uv:TEXCOORD0; half4 tint:COLOR; UNITY_VERTEX_INPUT_INSTANCE_ID };
   struct vary { float4 pos:SV_POSITION; half3 tint:COLOR; float2 uv:TEXCOORD0; UNITY_FOG_COORDS(1) };
   sampler2D _MainTex;
   vary vert(app v)
   {
    UNITY_SETUP_INSTANCE_ID(v);
    vary o;
    o.pos=UnityObjectToClipPos(v.pos);
    half3 n=UnityObjectToWorldNormal(v.normal);
    half3 c=v.tint.rgb;
    #ifndef UNITY_COLORSPACE_GAMMA
    c=GammaToLinearSpace(c);
    #endif
    o.tint=c*(.55h+.55h*saturate(dot(n,half3(-.36h,.8h,-.48h))));
    o.uv=v.uv;
    UNITY_TRANSFER_FOG(o,o.pos);
    return o;
   }
   half4 frag(vary i):SV_Target
   {
    half4 c=half4(tex2D(_MainTex,i.uv).rgb*i.tint,1);
    UNITY_APPLY_FOG(i.fogCoord,c);
    return c;
   }
   ENDCG
  }
 }
}
