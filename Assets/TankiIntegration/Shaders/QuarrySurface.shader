Shader "TankiIntegration/QuarrySurface"
{
    Properties
    {
        _MainTex ("Surface", 2D) = "white" {}
        _Color ("Tint", Color) = (1,1,1,1)
        _Glossiness ("Smoothness", Range(0,1)) = 0.12
        _Metres ("Metres per tile", Float) = 8
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" }
        CGPROGRAM
        #pragma surface surf Standard fullforwardshadows
        #pragma target 3.0
        sampler2D _MainTex;
        fixed4 _Color;
        half _Glossiness;
        float _Metres;
        struct Input { float3 worldPos; float3 worldNormal; };

        void surf(Input IN, inout SurfaceOutputStandard o)
        {
            // Project each face at the same physical scale, including the vertical cut faces.
            float3 p = IN.worldPos / max(0.1, _Metres);
            half3 w = IN.worldNormal * IN.worldNormal;
            w *= w;
            w /= max(0.001h, w.x + w.y + w.z);
            fixed3 stone = tex2D(_MainTex, p.zy).rgb * w.x
                         + tex2D(_MainTex, p.xz).rgb * w.y
                         + tex2D(_MainTex, p.xy).rgb * w.z;
            float level=IN.worldPos.y*1.9+sin(IN.worldPos.x*.38)+.6*sin(IN.worldPos.z*.56);
            half vein=smoothstep(.74,.97,sin(level))*saturate(1-w.y);
            half3 oxide=lerp(half3(.89,.83,.75),half3(1.28,.89,.62),vein);
            o.Albedo=stone*_Color.rgb*oxide*(.93+.13*sin(level*.57));
            o.Smoothness = _Glossiness;
            o.Alpha = 1;
        }
        ENDCG
    }
    FallBack "Diffuse"
}
