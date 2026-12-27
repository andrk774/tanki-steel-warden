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
        #pragma surface surf Standard noforwardadd addshadow
        #pragma target 3.0
        sampler2D _MainTex, _SWSlab;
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
            float2 projection=float2(p.x+p.z*.56,p.y-p.z*.47);
            half cuts=tex2D(_SWSlab,projection*1.74).g;
            half3 tint;
            if(_Metres>7){
                // Broken sedimentary layers follow the world height, not the UV seams.
                float level=IN.worldPos.y*2.1+sin(IN.worldPos.x*.38)+.6*sin(IN.worldPos.z*.56)+cuts*2;
                half seam=smoothstep(.74,.97,sin(level))*(1-w.y);
                half3 oxide=lerp(half3(.89,.79,.68),half3(1.40,.69,.44),seam);
                tint=oxide*(.89+.19*sin(level*.57));
            }else{
                // Concrete cuts are cast in four-metre panels with an oxidised toe.
                float2 slab=float2(w.x>w.z?IN.worldPos.z:IN.worldPos.x,IN.worldPos.y);
                half edge=smoothstep(.48,.5,abs(frac(slab.x*.25)-.5))*(1-w.y);
                half foot=1-smoothstep(.1,1.55,IN.worldPos.y);
                tint=lerp(half3(.89,.97,1.06),half3(.86,.57,.36),foot)*(1-.32*edge);
            }
            // Loose pale aggregate rests on upward-facing shelves, never on ceilings.
            half ledge=smoothstep(.62,.96,IN.worldNormal.y)*smoothstep(.25,.74,cuts);
            tint=lerp(tint,half3(1.24,1.09,.89),ledge*.42);
            o.Albedo=stone*_Color.rgb*tint*clamp(.95+(cuts-.53)*1.86,.54,1.38);
            o.Smoothness = _Glossiness*(1-.52*ledge);
            o.Alpha = 1;
        }
        ENDCG
    }
    FallBack "Diffuse"
}
