Shader "Steel Warden/Coachwork"
{
    Properties
    {
        _Atlas ("Machined surfaces", 2D) = "white" {}
        _Steel ("Steel", 2D) = "white" {}
        _Enamel ("Enamel", 2D) = "white" {}
        _Skin ("Equipped paint", 2D) = "white" {}
        _Series ("Series", Float) = 0
        _FinishColor ("Finish", Color) = (.2,.47,.48,1)
        _StripeColor ("Stripe", Color) = (1,.56,.13,1)
        _LensColor ("Optical glass", Color) = (.13,.84,1,1)
        _Insignia ("Insignia", Vector) = (0,0,0,0)
        _PaintColor ("Team tint", Color) = (1,1,1,1)
        _isSkin ("Custom paint", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "DisableBatching"="True" }
        CGPROGRAM
        #include "WardenFinish.cginc"
        #pragma target 3.0
        #pragma surface surf Standard vertex:vert fullforwardshadows
        #pragma multi_compile_local __ ROAD_RIM TRACK_LINK
        sampler2D _Atlas, _Steel, _Enamel, _Skin;
        #include "../BattleFinish.cginc"
        fixed4 _PaintColor;
        half _isSkin;
        struct Input { float3 local; float3 panel; };
        void vert(inout appdata_full v, out Input o)
        {
            UNITY_INITIALIZE_OUTPUT(Input,o);
            o.local = v.vertex.xyz;
            o.panel = v.texcoord.xyz;
        }
        void surf(Input i, inout SurfaceOutputStandard o)
        {
            float3 p = i.local;
            half3 c;
            half metal = .43;
            #if defined(ROAD_RIM)
                float r = length(p.xz);
                float2 uv = float2(.25,.75) + clamp(p.xz * .568,-.245,.245);
                half3 alloy = tex2D(_Atlas,uv).rgb;
                half tyre = smoothstep(.424,.446,r);
                c = lerp(alloy * 1.32, half3(.045,.053,.059),tyre);
                // Dark recess inside the rim, exposed metal on the machined lip.
                half band=smoothstep(.30,.32,r)*(1-smoothstep(.36,.38,r));
                c *= 1-.52*band;
                c += half3(.14,.13,.11)*smoothstep(.38,.395,r)*(1-smoothstep(.40,.416,r));
                metal = lerp(.51,.02,tyre);
            #elif defined(TRACK_LINK)
                // Each link rotates independently. Sample its own pad in local coordinates.
                float2 uv = float2(.25,.25)+clamp(p.xz * float2(.46,.32),-.238,.238);
                half3 pad = tex2D(_Atlas,uv).rgb;
                c = pad * lerp(.52,1.34,smoothstep(.22,.55,p.y));
                c += .095*smoothstep(.44,.51,abs(p.x));
                half grime = smoothstep(.04,.19,tex2D(_Steel,p.xz*1.6).g) * (1-smoothstep(.29,.65,p.y));
                c=lerp(c,half3(.22,.15,.085),.63*grime);metal-=grime*.23;
            #else
                float2 uv = (p.xz + p.y*float2(.72,-.58))*.38;
                half3 iron = tex2D(_Steel,uv*1.3).rgb;
                half3 enamel = tex2D(_Enamel,uv).rgb * half3(.83,1.02,1.14);
                half3 paint = lerp(factoryCoat(enamel,iron,uv),tex2D(_Skin,uv).rgb,_isSkin);
                float kind = i.panel.z;
                half3 plate = tex2D(_Atlas,i.panel.xy).rgb;
                c = paint * (.81 + iron.g*1.45);
                metal = .24;
                if (kind > .5) { c = iron * .62 + .026; metal = .48; }
                if (kind > 1.5) { c = iron * 1.35 + .17; metal = .59; }
                if (kind > 2.5) { c = _StripeColor.rgb*(.76 + iron.g); metal = .23; }
                if (kind > 3.5 && kind < 5.5)
                {
                    c = kind < 4.5 ? _LensColor.rgb : half3(.96,.082,.022);
                    o.Emission = c*1.35*_PaintColor.rgb;
                }
                if (kind > 5.5) { c = plate * 1.12; metal = .33; }
                if(kind<3.5)
                {
                    half grain=tex2D(_Steel,uv*4.7).g;
                    half dust=(1-smoothstep(.12,1.25,p.y))*saturate(.20+grain*.66);
                    c=lerp(c*(.84+grain*.58),half3(.105,.082,.06),dust);
                    metal*=1-.55*dust;
                }
                if (kind > 7.5) c=insignia(i.panel.xy,kind);
                else if (kind > 6.5)
                {
                    half coverage = smoothstep(.02,.09,plate.g-plate.r);
                    c = lerp(c,paint*(.54 + 2.45*plate.g),coverage);
                }
            #endif
            o.Albedo = saturate(c * _PaintColor.rgb);
            o.Metallic = _Series>3.5 && _Series<4.5 && metal<.28 ? .065 : metal;
            float2 brushed=p.xz+p.y*float2(.62,.41);
            half finish=tex2D(_Steel,brushed*float2(.86,5.6)).g;
            half wear=saturate(metal)*smoothstep(.15,.55,finish);
            o.Smoothness=saturate(.16+metal*.37+.13*step(5.5,_Series)+.23*wear);
            o.Metallic=saturate(o.Metallic+.17*wear);
            o.Occlusion=.88+.12*saturate(finish*2);
            BattleFinish(o);
            o.Alpha = 1;
        }
        ENDCG
    }
    FallBack "Standard"
}
