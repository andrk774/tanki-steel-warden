Shader "Steel Warden/Titans particles" {
    SubShader {
        Tags {"Queue"="Transparent" "RenderType"="Transparent"}
        Blend SrcAlpha OneMinusSrcAlpha
        ZWrite Off Cull Off
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            struct input { float4 p:POSITION; float3 uv:TEXCOORD0; half4 c:COLOR; };
            struct varying { float4 p:SV_POSITION; half3 uv:TEXCOORD0; half4 c:COLOR; };
            varying vert(input i){ varying o; o.p=UnityObjectToClipPos(i.p);o.uv=i.uv;o.c=i.c;
                #ifndef UNITY_COLORSPACE_GAMMA
                o.c.rgb=GammaToLinearSpace(o.c.rgb);
                #endif
                return o;
            }
            half4 frag(varying i):SV_Target{
                half r=dot(i.uv.xy,i.uv.xy);
                i.c.a*=lerp(1,saturate(1-r),i.uv.z);
                return i.c;
            }
            ENDCG
        }
    }
}
