Shader "Steel Warden/Titan alloy"
{
    Properties {
        _Series ("Finish", Float) = 0
        _Steel ("Rolled steel", 2D) = "gray" {}
        _FinishColor ("Ceramic armour", Color) = (.31,.44,.50,1)
        _StripeColor ("Safety panels", Color) = (1,.45,.08,1)
        _LensColor ("Optics", Color) = (.1,.86,1,1)
        _BattleWear ("Wear", Range(0,1)) = 0
        _Wreck ("Burnt", Range(0,1)) = 0
    }
    SubShader {
        Tags { "RenderType"="Opaque" "DisableBatching"="True" }
        Pass {
            Tags { "LightMode"="ForwardBase" }
            CGPROGRAM
            #pragma vertex ShadePlate
            #pragma fragment Metal
            #pragma target 3.0
            #include "UnityCG.cginc"
            #include "Lighting.cginc"
            #include "RebirthCoat.cginc"
            half _Series;
            sampler2D _Steel;
            half4 _FinishColor, _StripeColor, _LensColor;
            half _BattleWear, _Wreck;
            struct vertexData { float4 vertex:POSITION; float3 normal:NORMAL; float3 uv:TEXCOORD0; };
            struct surfaceData {
                float4 clip:SV_POSITION;
                float2 uv:TEXCOORD0;
                half4 baseLight:TEXCOORD1;
                half3 reflection:TEXCOORD2;
                half plate:TEXCOORD3;
            };

            // Evaluate the sky, ground bounce, main light and clear coat at the
            // vertices. One texture read per pixel, no extra passes for point lights.
            surfaceData ShadePlate(vertexData v){
                surfaceData o;
                o.clip=UnityObjectToClipPos(v.vertex);
                float3 p=mul(unity_ObjectToWorld,v.vertex).xyz;
                half3 n=UnityObjectToWorldNormal(v.normal);
                half3 view=normalize(_WorldSpaceCameraPos.xyz-p);
                half3 key=normalize(_WorldSpaceLightPos0.xyz+half3(.15,.38,-.08));
                half nl=saturate(dot(n,key));
                half up=n.y*.5+.5;
                half facing=saturate(dot(view,n));
                half rim=(1-facing)*(1-facing);
                half glint=saturate(dot(reflect(-view,n),key));
                glint*=glint;glint*=glint;glint*=glint;
                half sky=smoothstep(-.13,.24,reflect(-view,n).y);
                half code=v.uv.z;
                o.plate=abs(code)<.5?1:0;
                half3 paint=_FinishColor.rgb;
                half polished=.34;
                if(code<-.5){paint=half3(.058,.073,.085);polished=.08;}
                else if(code>2.5){paint=_StripeColor.rgb;polished=.26;}
                else if(code>1.5){paint=half3(.585,.622,.647);polished=.95;}
                else if(code>.5){paint=half3(.15,.185,.213);polished=.64;}
                half3 direct=clamp(_LightColor0.rgb,half3(.25,.31,.4),half3(1.22,1.17,1.11));
                half3 bounce=lerp(half3(.22,.18,.165),half3(.58,.68,.80),up);
                half3 lit=paint*(bounce+direct*(.14+.65*nl));
                half3 shine=polished*(half3(.065,.103,.16)*sky+rim*half3(.33,.48,.57)+direct*glint*glint*.63);
                float3 local=v.vertex.xyz;
                o.uv=(local.xz+local.y*float2(.44,-.76)+local.zx*.23)*.68;
                if(code>3.5){
                    half3 lens=code>4.5?half3(1,.19,.028):_LensColor.rgb;
                    lit=lens*(1.03+.27*rim);shine=lens*.11;
                }
                o.baseLight=half4(lit,(code>3.5)?0:1);
                o.reflection=shine;
                return o;
            }
            half4 Metal(surfaceData i):SV_Target {
                half grain=tex2D(_Steel,i.uv).g;
                half wear=_BattleWear*i.baseLight.a;
                half3 c=i.baseLight.rgb*lerp(1,.89+.46*grain,i.baseLight.a)+i.reflection;
                c=lerp(c,painted38(c,_StripeColor.rgb,i.uv,_Series),i.plate);
                c=lerp(c,half3(.135,.096,.075),saturate(wear*(1.1-grain*2.2))*.73);
                c=lerp(c,half3(.09,.078,.071)*(.62+grain),_Wreck);
                return half4(c,1);
            }
            ENDCG
        }
        UsePass "Legacy Shaders/VertexLit/SHADOWCASTER"
    }
    Fallback Off
}
