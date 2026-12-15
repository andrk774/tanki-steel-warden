Shader "Tanki/Hangar Light"
{
    Properties { _MainTex("Map",2D)="white" {} _Color("Light color",Color)=(.12,.6,1,1) _Intensity("Intensity",Float)=1.5 }
    SubShader
    {
        Tags { "RenderType"="Opaque" }
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _MainTex;
            struct v2f {float4 position:SV_POSITION; float2 uv:TEXCOORD0;};
            float4 _Color;float _Intensity;
            v2f vert(appdata_base v){v2f o;o.position=UnityObjectToClipPos(v.vertex);o.uv=v.texcoord.xy;return o;}
            half4 frag(v2f i):SV_Target{return half4(tex2D(_MainTex,i.uv).rgb*_Color.rgb*_Intensity,1);}
            ENDCG
        }
    }
}
