Shader "Tanki/Hangar Light"
{
    Properties { _Color("Light color",Color)=(.12,.6,1,1) _Intensity("Intensity",Float)=1.5 }
    SubShader
    {
        Tags { "RenderType"="Opaque" }
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            struct v2f {float4 position:SV_POSITION;};
            float4 _Color;float _Intensity;
            v2f vert(appdata_base v){v2f o;o.position=UnityObjectToClipPos(v.vertex);return o;}
            half4 frag(v2f i):SV_Target{return half4(_Color.rgb*_Intensity,1);}
            ENDCG
        }
    }
}
