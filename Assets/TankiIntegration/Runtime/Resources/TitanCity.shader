Shader "Steel Warden/Titan City"
{
    Properties
    {
        _Apron ("Shadow and aggregate", 2D) = "white" {}
        _Night ("Blue hour", Range(0,1)) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            Tags { "LightMode"="ForwardBase" }
            CGPROGRAM
            #pragma target 2.0
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #include "UnityCG.cginc"
            #include "Lighting.cginc"

            sampler2D _Apron;
            half _Night;

            struct Vertex
            {
                float4 vertex : POSITION;
                half3 normal : NORMAL;
                half4 color : COLOR;
            };
            struct Varying
            {
                float4 pos : SV_POSITION;
                half4 color : COLOR;
                float4 uv : TEXCOORD0;
                UNITY_FOG_COORDS(1)
            };

            Varying vert(Vertex v)
            {
                Varying o;
                o.pos = UnityObjectToClipPos(v.vertex);
                half3 n = UnityObjectToWorldNormal(v.normal);
                half ndl = saturate(dot(n,_WorldSpaceLightPos0.xyz));
                half3 ambient = max(half3(.18,.20,.245),ShadeSH9(half4(n,1)));
                half3 lighting = .83h * ambient + _LightColor0.rgb * (.82h * ndl);
                lighting *= lerp(1.0h, .73h, _Night);
                half3 albedo = v.color.rgb;
                #ifndef UNITY_COLORSPACE_GAMMA
                    albedo = GammaToLinearSpace(albedo);
                #endif
                // Skylight bounce, recessed lower walls and amber interior lights.
                half wall = 1 - abs(v.normal.y);
                lighting *= 1 - .38h * wall * saturate(1 - v.vertex.y * .28h);
                half3 lit = albedo * lerp(lighting,half3(1.28,1.28,1.28),v.color.a);
                half3 rim = half3(.018,.036,.065) * saturate(v.vertex.y * .026h);
                o.color = half4(lit + rim * wall, step(v.vertex.y,.05) * saturate(v.normal.y));
                float2 facade = float2(v.vertex.x + v.vertex.z,v.vertex.y);
                o.uv.xy = lerp(v.vertex.xz,facade,wall);
                o.uv.zw = v.vertex.xz / 128.0 + .5;
                UNITY_TRANSFER_FOG(o,o.pos);
                return o;
            }

            half4 frag(Varying i) : SV_Target
            {
                half3 field = tex2D(_Apron,i.uv.zw).rgb;
                half grain = tex2D(_Apron,i.uv.xy*.162).b;
                half bulk = tex2D(_Apron,i.uv.xy*.024).b;
                half2 seam = abs(frac(i.uv.xy * .25)-.5);
                half gap = smoothstep(.481h,.498h,max(seam.x,seam.y));
                half fleck = (.86h + .21h * grain + .07h * bulk) * (1 - .12h * gap);
                half contact = (.53h + .47h * field.r) * (.48h + .52h * field.g);
                half glaze = smoothstep(.45h,.88h,bulk+.17h*grain);
                half3 rgb = i.color.rgb * fleck;
                rgb += half3(.013,.025,.045) * (glaze * i.color.a * (1 + _Night));
                rgb *= lerp(1.0h,contact,i.color.a);
                UNITY_APPLY_FOG(i.fogCoord,rgb);
                return half4(rgb,1);
            }
            ENDCG
        }
    }
    Fallback "Sprites/Default"
}
