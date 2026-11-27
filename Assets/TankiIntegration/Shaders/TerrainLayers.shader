Shader "TankiIntegration/TerrainLayers"
{
    Properties
    {
        _Color ("Tint", Color) = (1,1,1,1)
        [HideInInspector] _MainTex ("Main", 2D) = "white" {}
        _MainTex1 ("Ground", 2D) = "white" {}
        _MainTex2 ("Layer 2", 2D) = "white" {}
        _MainTex3 ("Layer 3", 2D) = "white" {}
        _Masks ("Blend mask", 2D) = "black" {}
        _Glossiness ("Smoothness", Range(0,1)) = 0.1
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" }
        LOD 200
        CGPROGRAM
        #pragma surface surf Standard fullforwardshadows
        #pragma target 3.0
        sampler2D _MainTex1, _MainTex2, _MainTex3, _Masks;
        float4 _MainTex1_ST, _MainTex2_ST, _MainTex3_ST;
        fixed4 _Color;
        half _Glossiness;
        struct Input { float2 uv_Masks; };
        void surf(Input IN, inout SurfaceOutputStandard o)
        {
            fixed4 mask = tex2D(_Masks, IN.uv_Masks);
            fixed3 a = tex2D(_MainTex1, IN.uv_Masks * _MainTex1_ST.xy + _MainTex1_ST.zw).rgb;
            fixed3 b = tex2D(_MainTex2, IN.uv_Masks * _MainTex2_ST.xy + _MainTex2_ST.zw).rgb;
            fixed3 c = tex2D(_MainTex3, IN.uv_Masks * _MainTex3_ST.xy + _MainTex3_ST.zw).rgb;
            o.Albedo = lerp(lerp(a, b, mask.r), c, mask.g) * _Color.rgb;
            o.Smoothness = _Glossiness; o.Metallic = 0; o.Alpha = 1;
        }
        ENDCG
    }
    FallBack "Diffuse"
}
