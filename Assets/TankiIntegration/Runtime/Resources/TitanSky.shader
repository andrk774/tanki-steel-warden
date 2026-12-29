Shader "Steel Warden/Titans sky" {
    Properties { _Haze("Haze",Color)=(1,1,1,1) _High("Zenith",Color)=(.1,.3,.5,1) }
    SubShader { Tags {"Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox"}
        Cull Off ZWrite Off
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            struct v2f { float4 p:SV_POSITION; float3 ray:TEXCOORD0; };
            v2f vert(float4 p:POSITION){ v2f o; o.p=UnityObjectToClipPos(p);o.ray=p.xyz;return o;}
            half4 _Haze,_High;
            half4 frag(v2f i):SV_Target{
                half3 d=normalize(i.ray);
                half f=saturate(d.y*1.8);
                half glow=saturate(dot(d,half3(.47,.3,.83)));
                return half4(lerp(_Haze.rgb,_High.rgb,sqrt(f))+half3(1,.68,.39)*(pow(glow,32)*.48+smoothstep(.9984,.9989,glow)),1);
            }
            ENDCG
        }
    }
}
