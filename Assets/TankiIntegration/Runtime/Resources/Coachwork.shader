Shader "Steel Warden/Coachwork"
{
    Properties
    {
        _TripoColor ("Transferred color", 2D) = "white" {}
        _TripoSurface ("Normal XY, roughness, metallic", 2D) = "white" {}
        _BattleWear ("Impact wear",Range(0,1))=0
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
        #pragma multi_compile_local __ ROAD_RIM TRACK_LINK TRIPO_COAT
        sampler2D _TripoColor, _TripoSurface;
        sampler2D _Atlas, _Steel, _Enamel, _Skin;
        #include "../BattleFinish.cginc"
        fixed4 _PaintColor;
        half _isSkin, _BattleWear;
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
                // Soil collects around the tyre bead, leaving the machined edge clear.
                half deposit=tex2D(_Steel,p.xz*2.8).g;
                half rimDirt=smoothstep(.12,.33,deposit)*smoothstep(.26,.43,r);
                c=lerp(c,half3(.125,.084,.044),rimDirt*.62);
                metal = lerp(.51,.02,tyre);
            #elif defined(TRACK_LINK)
                // Each link rotates independently. Sample its own pad in local coordinates.
                float2 uv = float2(.25,.25)+clamp(p.xz * float2(.46,.32),-.238,.238);
                half3 pad = tex2D(_Atlas,uv).rgb;
                c = pad * lerp(.52,1.34,smoothstep(.22,.55,p.y));
                c += .095*smoothstep(.44,.51,abs(p.x));
                half grime = smoothstep(.04,.19,tex2D(_Steel,p.xz*1.6).g) * (1-smoothstep(.29,.65,p.y));
                c=lerp(c,half3(.22,.15,.085),.63*grime);metal-=grime*.23;
                half polished=smoothstep(.39,.49,abs(p.x))*(1-grime);
                c+=half3(.12,.13,.14)*polished;
                metal+=.28*polished;
            #else
                float2 uv = (p.xz + p.y*float2(.72,-.58))*.38;
                half3 iron = tex2D(_Steel,uv*1.3).rgb;
                half3 enamel = tex2D(_Enamel,uv).rgb * half3(.83,1.02,1.14);
                half3 paint = lerp(factoryCoat(enamel,iron,uv),tex2D(_Skin,uv).rgb,_isSkin);
                float kind = i.panel.z;
                half3 plate = tex2D(_Atlas,i.panel.xy).rgb;
                c = paint * (.81 + iron.g*1.45);
                metal = .24;
                // Blender palette. Equipped paints still override factory armor.
                if (kind < -.5 && kind > -2.5 && _isSkin < .5)
                {
                    half3 baseCoat = kind > -1.5 ? half3(.38,.42,.28) : half3(.28,.31,.35);
                    c = factoryCoat(baseCoat,iron,uv) * (.81 + iron.g*1.45);
                }
                if (kind < -2.5 && kind > -3.5) { c = .025 + iron * .18; metal = .04; }
                if (kind < -3.5 && _isSkin < .5)
                {
                    half3 coat = kind > -4.5 ? half3(.65,.61,.49) : half3(.32,.4,.47);
                    c = factoryCoat(coat,iron,uv) * (.81 + iron.g*1.45);
                }
                if (kind < -5.5) c = _Series>.5 ? _StripeColor.rgb : half3(.65,.14,.07);
                if (kind > .5) { c = iron * .62 + .026; metal = .48; }
                if (kind > 1.5) { c = iron * 1.35 + .17; metal = .59; }
                if (kind > 2.5) { c = _StripeColor.rgb*(.76 + iron.g); metal = .23; }
                if (kind > 3.5 && kind < 5.5)
                {
                    c = kind < 4.5 ? _LensColor.rgb : half3(.96,.082,.022);
                    o.Emission = c*1.35*_PaintColor.rgb;
                }
                if (kind > 5.5) { c = plate * 1.12; metal = .33; }
                #if defined(TRIPO_COAT)
                // Factory paint only. Retain purchased liveries, lights and damage.
                half4 surfaceMap = tex2D(_TripoSurface,i.panel.xy);
                half3 pigment = tex2D(_TripoColor,i.panel.xy).rgb;
                half transfer = kind < 3.5 && _isSkin < .5 && _Series < .5 ? 1 : 0;
                half strength = transfer * (kind > -2.5 && kind < -.5 ? .76 : .38);
                c = lerp(c,pigment*(.89 + iron.g*.7),strength);
                metal = lerp(metal,surfaceMap.a,.62*transfer);
                half2 relief = (surfaceMap.rg*2-1)*(.72*transfer);
                o.Normal = half3(relief,sqrt(saturate(1-dot(relief,relief))));
                #endif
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
            #if defined(TRIPO_COAT)
            o.Smoothness = lerp(o.Smoothness,1-surfaceMap.b,.66*transfer);
            #endif
            o.Metallic=saturate(o.Metallic+.17*wear);
            o.Occlusion=.88+.12*saturate(finish*2);
            #if !defined(ROAD_RIM) && !defined(TRACK_LINK)
            // Weld beads and scorched paint remain in local space during recoil.
            float2 plateUV=float2(p.x+.42*p.y,p.z+.73*p.y);
            float seam=abs(frac(plateUV.y*1.35+.2)-.5);
            half bead=1-smoothstep(.006,.021+fwidth(seam),seam);
            bead*=saturate(1-fwidth(plateUV.y)*8);
            half ripple=.5+.5*sin(plateUV.x*148);
            half oxide=tex2D(_Steel,plateUV*.48).g;
            half pits=smoothstep(.31,.52,oxide*1.7+finish*.66);
            half burn=saturate(_BattleWear*(.28+1.17*pits));
            if(kind<.5 && kind>-5.5){
                half chips=smoothstep(.38,.51,finish+oxide*.63)*smoothstep(.38,.9,ripple);
                half soot=saturate(_BattleWear*.74)*smoothstep(.15,.45,oxide);
                o.Albedo*=.88+.2*finish;
                o.Albedo=lerp(o.Albedo,half3(.18,.16,.13),chips*.56);
                o.Metallic=lerp(o.Metallic,.71,chips);
                o.Albedo*=1-.68*soot;
                o.Albedo=lerp(o.Albedo,half3(.24,.23,.2)*(.48+.7*ripple),bead*.78);
                o.Albedo=lerp(o.Albedo,half3(.038,.021,.013)+oxide*.056,burn);
                o.Metallic=lerp(o.Metallic,.69,bead);
                o.Smoothness=lerp(o.Smoothness,.1,burn);
            }
            #endif
            BattleFinish(o);
            #if !defined(ROAD_RIM) && !defined(TRACK_LINK)
            o.Emission+=_Wreck*half3(.86,.093,.005)*bead*pits*(.7+.3*sin(_Time.y*4+p.x*13));
            #endif
            o.Alpha = 1;
        }
        ENDCG
    }
    FallBack "Standard"
}
