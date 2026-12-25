Shader "Steel Warden/Live shoes" {
 SubShader { Tags {"RenderType"="Opaque"}
  Pass {
   CGPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #pragma multi_compile_fog
   #include "UnityCG.cginc"
   sampler2D _SWAlloy;
   struct V { float4 pos:SV_POSITION; half3 light:COLOR; float2 uv:TEXCOORD0; UNITY_FOG_COORDS(1) };
   V vert(appdata_full v){
    V o;
    o.pos=UnityObjectToClipPos(v.vertex);
    o.uv=v.texcoord.xy;
    float3 n=UnityObjectToWorldNormal(v.normal);
    o.light=v.color.rgb*(.28+.17*n.y+.38*saturate(dot(n,float3(.54,.71,-.45))));
    UNITY_TRANSFER_FOG(o,o.pos);
    return o;
   }
   fixed4 frag(V i):SV_Target{
    half3 steel=tex2D(_SWAlloy,i.uv*float2(.86,.42)).rgb;
    half rib=1-smoothstep(.04,.12,abs(i.uv.y-.5));
    half edge=smoothstep(.34,.44,abs(i.uv.x-.5));
    half lug=1-smoothstep(.005,.011,dot(abs(i.uv-.5)-half2(.39,.19),abs(i.uv-.5)-half2(.39,.19)));
    half3 rgb=i.light*(.31+steel*1.23+.49*rib+.18*edge+.78*lug);
    fixed4 col=fixed4(rgb,1);
    UNITY_APPLY_FOG(i.fogCoord,col);
    return col;
   }
   ENDCG
  }
 }
}
