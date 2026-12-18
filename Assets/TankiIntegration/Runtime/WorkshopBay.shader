Shader "Steel Warden/Workshop Bay"
{
    Properties { _MainTex ("Baked lighting", 2D) = "white" {} }
    SubShader
    {
        Tags { "RenderType"="TransparentCutout" "Queue"="AlphaTest" }
        Cull Off
        CGPROGRAM
        #pragma surface surf Lambert noambient noforwardadd
        sampler2D _MainTex;
        struct Input { float2 uv_MainTex; };
        void surf(Input i, inout SurfaceOutput o)
        {
            fixed4 c = tex2D(_MainTex,i.uv_MainTex);
            clip(c.a-.4);
            o.Albedo = c.rgb * .36;
            o.Emission = c.rgb * .85;
            o.Alpha = 1;
        }
        ENDCG
    }
}
