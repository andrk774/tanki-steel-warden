Shader "Steel Warden/Arena atmosphere"
{
    Properties
    {
        [NoScaleOffset] _Field ("Weather", 2D) = "gray" {}
        _Horizon ("Horizon", Color) = (.6,.7,.8,1)
        _Zenith ("Zenith", Color) = (.12,.33,.55,1)
        _Beam ("Sunlight", Color) = (1,.9,.7,1)
        _SunDir ("Sun direction", Vector) = (0,1,0,0)
        _Front ("Offset, cover and ash", Vector) = (0,0,0,0)
        _Cloud ("Storm", Range(0,1)) = 0
    }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off
        Pass
        {
            CGPROGRAM
            #pragma target 3.0
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile __ LOW_SKY
            #pragma multi_compile_local __ SKY_CURTAIN SKY_ORBIT
            #include "UnityCG.cginc"

            sampler2D _Field;
            half4 _Horizon, _Zenith, _Beam;
            float4 _SunDir, _Front;
            half _Cloud;

            struct SkyVertex { float4 clipPos : SV_POSITION; float3 ray : TEXCOORD0; };
            SkyVertex vert(float4 p : POSITION)
            {
                SkyVertex o;
                o.clipPos=UnityObjectToClipPos(p);
                o.ray=p.xyz;
                return o;
            }

            #if defined(SKY_ORBIT)
            half3 Orbit(float3 d, half3 color, half stars)
            {
                // A sunlit limb over the east gantry. The sphere intersection
                // uses chord length to preserve its silhouette at wide FOVs.
                const float3 axis=float3(.897,.36,.257);
                float3 delta=(d-axis)*3.7;
                float r2=dot(delta,delta);
                float depth=sqrt(saturate(1-r2));
                float3 n=delta-axis*depth;
                half lit=saturate(dot(n,float3(-.49,.79,-.36))+.12);
                half limb=1-depth;
                float2 surface=n.zy*float2(.35,.54)+float2(_Time.y*.0009,.28);
                half3 swirls=tex2D(_Field,surface).rgb;
                half cloud=smoothstep(.50,.73,swirls.r+swirls.g*.15);
                half3 sea=lerp(half3(.005,.035,.095),half3(.08,.47,.51),swirls.b);
                half3 globe=lerp(sea,half3(.78,.87,1),cloud)*lit;
                globe+=half3(.16,.66,1)*limb*limb*(.12+lit);
                color+=half3(.68,.84,1)*stars;
                color+=half3(.028,.22,.47)*saturate(1.14-r2)*2;
                return lerp(globe,color,smoothstep(.986,1.009,r2));
            }
            #endif

            half4 frag(SkyVertex i) : SV_Target
            {
                float3 d=normalize(i.ray);
                float h=saturate(d.y);
                half3 haze=_Horizon.rgb;
                half light=smoothstep(.018,.20,dot(haze,half3(.25,.6,.15)));
                float facing=saturate(dot(d,_SunDir.xyz));
                half f2=facing*facing, f4=f2*f2, f8=f4*f4, f16=f8*f8;
                half halo=.22*f4+.56*f16+.62*f16*f16;
                half disc=smoothstep(.99965,.99986,facing);
                half3 sky=lerp(haze,_Zenith.rgb*lerp(.24,1.,light),sqrt(h));
                half3 beam=lerp(half3(.22,.35,.58),_Beam.rgb,light);

                #if defined(SKY_ORBIT)
                    half stars=tex2D(_Field,d.xz*3.1/(1+h)).a;
                    sky=Orbit(d,sky+beam*(disc+.1*halo),stars);
                #else
                    float2 wind=_Time.y*float2(.0017,.00063);
                    float2 uv=d.xz*(.23/(h+.14))+_Front.xy+wind;
                    half3 bank=tex2D(_Field,uv).rgb;
                    half density=bank.r+.18*(bank.g-.64);
                    half diffuse=bank.b;
                    #if !defined(LOW_SKY)
                        half3 curls=tex2D(_Field,uv.yx*3.37+wind).rgb;
                        density+=.22*(curls.b-.5);
                        half3 detail=tex2D(_Field,uv*9.81+wind*2).rgb;
                        density+=(detail.g-.64)*.096;
                        // Density in the direction of the sun shades the
                        // underside of the clouds and picks out silver edges.
                        half occluder=tex2D(_Field,uv+.036*_SunDir.xz).r;
                        diffuse=saturate(.55+3.8*(bank.r-occluder));
                    #endif
                    half thickness=density+_Cloud*.146+_Front.z;
                    half cover=smoothstep(.452,.614,thickness);
                    half edge=1-smoothstep(.49,.75,thickness);
                    half3 shadow=haze*half3(.55,.64,.76);
                    half3 sunlit=haze*.69+beam*(.07+.34*light);
                    half3 clouds=lerp(shadow,sunlit,saturate(edge*.71+diffuse*.54-.43*_Cloud));
                    clouds+=beam*edge*halo*.47;
                    // Low glowing ash over the volcanic rim.
                    half3 fire=half3(.57,.082,.014)*_Front.w;
                    clouds=lerp(clouds,shadow*.56+fire*(.25+edge)*(1-h),_Front.w);
                    sky+=fire*saturate(1-2*h);
                    sky+=beam*(.28*halo+disc*(1.3+light));

                    #if !defined(LOW_SKY) || defined(SKY_CURTAIN)
                        half stars=tex2D(_Field,d.xz*3.1/(1+h)).a;
                        sky+=half3(.56,.73,.94)*stars*(1-light);
                    #endif
                    #if defined(SKY_CURTAIN)
                        // Map the ribbon around the vertical axis without a
                        // longitude seam. Fine filaments move faster than the bow.
                        float2 radial=d.xz*rsqrt(max(.001,dot(d.xz,d.xz)));
                        half bend=tex2D(_Field,radial*.54+wind*1.6).r;
                        half ray=tex2D(_Field,radial*3.2-wind*6).b;
                        half elevation=h-.075-.41*bend;
                        half ribbon=smoothstep(-.055,.016,elevation)*saturate(1-3.2*elevation);
                        half3 aurora=lerp(half3(.035,.77,.49),half3(.37,.085,.64),saturate(elevation*6));
                        sky+=aurora*ribbon*ray*(1-.77*light);
                    #endif
                    sky=lerp(sky,clouds,cover);
                #endif
                // Fade into the same fog used by the playable map and its outline.
                return half4(lerp(haze,sky,smoothstep(0,.16,h)),1);
            }
            ENDCG
        }
    }
}
