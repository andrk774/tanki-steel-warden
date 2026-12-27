Shader "Steel Warden/Station Air"
{
    Properties
    {
        _Gain("Exposure",Float)=1
        _Flakes("Drift",Float)=1
    }
    SubShader
    {
        Tags { "Queue"="Transparent+5" "RenderType"="Transparent" "IgnoreProjector"="True" "DisableBatching"="True" }
        Pass
        {
            Blend One One
            ColorMask RGB
            ZTest LEqual
            ZWrite Off
            Cull Off
            CGPROGRAM
            #pragma target 3.0
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #include "UnityCG.cginc"

            half _Gain, _Flakes;
            struct Attributes {
                float4 vertex : POSITION;
                half4 tint : COLOR;
                float2 uv : TEXCOORD0;
                float4 shape : TEXCOORD1;
            };
            struct Varyings {
                float4 pos : SV_POSITION;
                half3 light : COLOR0;
                half3 uv : TEXCOORD0;
                UNITY_FOG_COORDS(1)
            };

            Varyings vert(Attributes v)
            {
                Varyings o;
                float3 p=UnityObjectToViewPos(v.vertex.xyz);
                float mode=v.shape.w;
                half gain=_Gain*v.tint.a;
                o.uv=half3(v.uv,0);
                if (mode<0)
                {
                    // Align one tapered ribbon to the lamp axis in view space.
                    float3 ray=mul((float3x3)UNITY_MATRIX_MV,v.shape.xyz);
                    float3 crossAxis=cross(p,ray);
                    float3 side=crossAxis*rsqrt(max(dot(crossAxis,crossAxis),.0001));
                    float t=v.uv.y*.5+.5;
                    p+=ray*t+side*(v.uv.x*lerp(.38,3.4,t));
                    o.uv.z=1;
                    gain*=1-t*t;
                }
                else
                {
                    if (mode>0)
                    {
                        float fall=frac(mode+_Time.y*.35);
                        float sway=sin(6.283185*(fall+mode));
                        p+=mul((float3x3)UNITY_MATRIX_MV,float3(.3*sway,2-4*fall,.23*sway));
                        gain*=_Flakes*(4*fall*(1-fall));
                    }
                    p.xy+=v.uv*v.shape.xy;
                }
                o.pos=mul(UNITY_MATRIX_P,float4(p,1));
                o.light=v.tint.rgb*gain;
                UNITY_TRANSFER_FOG(o,o.pos);
                return o;
            }
            half4 frag(Varyings i) : SV_Target
            {
                half r2=dot(i.uv.xy,i.uv.xy);
                half halo=saturate(1-r2);
                half shaft=saturate(1-i.uv.x*i.uv.x);
                // Fade the source and the tip without a hard edge on the ground.
                shaft*=shaft*smoothstep(-1,-.88,i.uv.y);
                half profile=lerp(halo*halo*halo,shaft,i.uv.z);
                half4 col=half4(i.light*profile,0);
                UNITY_APPLY_FOG_COLOR(i.fogCoord,col,half4(0,0,0,0));
                return col;
            }
            ENDCG
        }
    }
}
