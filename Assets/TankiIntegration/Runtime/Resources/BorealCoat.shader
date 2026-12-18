Shader "Steel Warden/Boreal Coat"
{
    Properties
    {
        _Enamel("Satin enamel", 2D) = "white" {}
        _Steel("Worn graphite", 2D) = "white" {}
        _Series ("Series", Float) = 0
        _FinishColor ("Finish", Color) = (.2,.47,.48,1)
        _StripeColor ("Stripe", Color) = (1,.56,.13,1)
        _LensColor ("Optical glass", Color) = (.13,.84,1,1)
        _Insignia ("Insignia", Vector) = (0,0,0,0)
        _PaintColor("Tint", Color) = (1,1,1,1)
        _Turret("Turret", Float) = 0
        _Layer("Material", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "DisableBatching"="True" }
        CGPROGRAM
        #include "WardenFinish.cginc"
        #pragma surface surf Standard vertex:vert fullforwardshadows
        #pragma target 3.0
        sampler2D _Enamel, _Steel;
        float4x4 _ToPart;
        half _Layer, _Turret;
        #include "../BattleFinish.cginc"
        fixed4 _PaintColor;
        struct Input { float3 part; float3 localPos; };
        void vert(inout appdata_full v, out Input o)
        {
            UNITY_INITIALIZE_OUTPUT(Input,o);
            o.part = mul(_ToPart,v.vertex).xyz;
            o.localPos = v.vertex.xyz;
        }
        float band(float distance, float radius)
        {
            float aa = max(fwidth(distance),.001);
            return 1 - smoothstep(radius-aa,radius+aa,abs(distance));
        }
        void surf(Input i, inout SurfaceOutputStandard o)
        {
            float3 p = i.part;
            // Use the same projection across the stepped surfaces, including steep side walls.
            float2 uv = (p.xz + p.y * float2(.72,-.58)) * .38;
            half3 iron = tex2D(_Steel, uv * 1.3).rgb;
            half3 enamel = tex2D(_Enamel, uv).rgb;
            half3 baseColor = factoryCoat(enamel * half3(.9,1.06,1.2),iron,uv);
            half grit = saturate((iron.g-.055)*7.5);
            baseColor *= .62 + grit*.82;
            float coord = p.x + .21*p.z - lerp(.59,.41,_Turret) + p.y*.1;
            half stripe = band(coord,.135);
            half scuff = smoothstep(.14,.255,iron.r);
            half dark = saturate(_Layer + _Turret*smoothstep(1.0,1.15,p.z));
            half3 orange = _StripeColor.rgb * (.8 + iron.r*1.2);
            baseColor = lerp(baseColor,orange,stripe);
            half metal = saturate(dark + .68 * scuff);
            baseColor = lerp(baseColor,iron * half3(.48,.59,.72),metal);
            if (_Layer < 1.5)
            {
                // Frame the chamfered panels with a narrow rolled edge. Use part space
                // for the upper assembly, which can be one merged mesh.
                float2 xy = abs(i.localPos.xz);
                float topEdge = min(.39-max(xy.x,xy.y),.648-xy.x-xy.y);
                float sideHeight = i.localPos.y;
                half inset = band(topEdge-.015,.008);
                half border = band(topEdge+.002,.006);
                half baseStrip = 1-smoothstep(.14,.18,sideHeight);
                half contour = band(sideHeight-.18,.024);
                float side = abs(p.x);
                half upper = smoothstep(.8,1.05,side);
                float slash = p.z+.56*p.y-.45;
                half shoulder = band(slash,.095)*upper;
                if (_Turret > .5)
                {
                    inset = band(p.y-.65,.012)*upper;
                    border = band(p.y-.68,.009)*upper;
                    baseStrip = 1-smoothstep(.33,.36,p.y);
                    contour = band(p.y-.36,.011);
                    baseColor = lerp(baseColor,orange,shoulder);
                    baseColor *= .85 + .15 * smoothstep(.36,.85,p.y);
                }
                else
                {
                    // Separate the panels from the darker running gear at a distance.
                    float panel = abs(p.x);
                    half groove = band(panel-.84,.016);
                    half lip = band(panel-.81,.009);
                    half seam = band(abs(p.z)-1.06,.018);
                    inset = max(inset,max(groove,seam));
                    border = max(border,lip);
                    baseColor *= .58 + .42*smoothstep(.08,.9,sideHeight);
                    half highlight = band(abs(p.z)-.46,.09)*smoothstep(1.18,1.44,panel);
                    baseColor = lerp(baseColor,orange,highlight);
                }
                baseColor *= (1 - .68 * baseStrip) * (1 - .72 * inset);
                half rubbed = saturate((border+.72*contour) * (.42 + grit));
                baseColor = lerp(baseColor,half3(.36,.39,.43),rubbed);
                metal = max(metal,.64*rubbed);
            }
            if (_Layer > 1.5)
            {
                // Axial bands on the existing cylindrical road wheels. Fade at subpixel sizes.
                float r = length(i.localPos.xz);
                half rim = band(r-.42,.019) + band(r-.26,.011);
                half hub = band(r,.24);
                baseColor = iron * half3(.62,.69,.74) * (.62 + rim * 2 + hub * .55);
                baseColor *= 1 - .75 * smoothstep(.45,.48,r);
            }
            // Fine steel grain fades with the screen footprint; keep painted markings intact.
            half fade = 1-smoothstep(.012,.065,max(fwidth(uv.x),fwidth(uv.y)));
            half grain = (tex2D(_Steel,uv*6).g-iron.g)*fade;
            half grime = (1-smoothstep(-.2,.6,p.y))*(1-_Turret)*saturate(.48+grit*.4);
            baseColor *= 1+grain*.24;
            baseColor = lerp(baseColor,baseColor*half3(.72,.65,.57),grime*.55);
            half dust=saturate(grime*(.48+iron.g));
            o.Albedo = saturate(lerp(baseColor * _PaintColor.rgb, half3(.12,.089,.065),dust));
            o.Metallic = lerp((_Series>3.5 && _Series<4.5) ? .057 : .22,.61,metal);
            o.Smoothness = saturate(.38 + iron.g * .61 - .22*scuff + .13*step(5.5,_Series));
            o.Smoothness = saturate(o.Smoothness+.10*metal-.24*grime+grain*.4-.085);
            // Satin machining in exposed steel. Suppress subpixel grooves in chase view.
            half brushing=(tex2D(_Steel,uv*float2(2,19)).r-.35)*fade;
            half worn=saturate(scuff*1.5+metal*.45)*(1-dust);
            o.Albedo=lerp(o.Albedo,half3(.34,.37,.39),worn*.23);
            o.Smoothness=saturate(o.Smoothness+worn*(.08+.16*brushing)-dust*.14);
            o.Metallic=saturate(o.Metallic+worn*.23-dust*.18);
            o.Occlusion = 1-.18*grime;
            BattleFinish(o);
            o.Alpha = 1;
        }
        ENDCG
    }
    FallBack "Standard"
}
