Shader "TankiIntegration/Foliage"
{
    Properties
    {
        _Color ("Tint", Color) = (1,1,1,1)
        _MainTex ("Texture", 2D) = "white" {}
        _Cutoff ("Alpha cutoff", Range(0,1)) = 0.4
        _Glossiness ("Smoothness", Range(0,1)) = 0.1
    }
    SubShader
    {
        Tags { "Queue"="AlphaTest" "RenderType"="TransparentCutout" }
        Cull Off
        CGPROGRAM
        #pragma surface surf Standard alphatest:_Cutoff addshadow fullforwardshadows vertex:sway
        #pragma target 3.0
        sampler2D _MainTex;
        fixed4 _Color;
        half _Glossiness;
        struct Input { float2 uv_MainTex; float3 worldPos; };
        void sway(inout appdata_full v)
        {
            float3 p=mul(unity_ObjectToWorld,v.vertex).xyz;
            float phase=p.x*.29+p.z*.38+_Time.y*1.57;
            float swayAmount=(sin(phase)+.31*sin(phase*2.8))*saturate(v.texcoord.y)*.095;
            v.vertex.xyz+=mul((float3x3)unity_WorldToObject,float3(swayAmount,0,swayAmount*.53));
        }
        void surf(Input IN, inout SurfaceOutputStandard o)
        {
            fixed4 color = tex2D(_MainTex, IN.uv_MainTex) * _Color;
            half sun = saturate(IN.uv_MainTex.y*.7 + .24*sin(dot(IN.worldPos.xz,float2(.21,.32))));
            half3 tint = lerp(half3(.58,.81,.87),half3(1.24,1.05,.63),sun);
            o.Albedo = color.rgb*tint; o.Emission=color.rgb*sun*.08; o.Alpha = color.a; o.Smoothness = _Glossiness; o.Metallic = 0;
        }
        ENDCG
    }
    FallBack "Transparent/Cutout/Diffuse"
}
