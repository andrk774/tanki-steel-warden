Shader "Steel Warden/District surface"
{
    Properties
    {
        _MainTex ("Original surface", 2D) = "white" {}
        _Color ("Tint", Color) = (1,1,1,1)
        _Glossiness ("Smoothness", Range(0,1)) = .16
        _Metallic ("Exposed steel", Range(0,1)) = 0
        _TileMetres ("Metres per tile or zero for mesh UV", Float) = 0
        _Yard ("Ground treatment", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" }
        CGPROGRAM
        #pragma surface surf Standard noforwardadd addshadow
        #pragma target 3.0
        #include "Verge.cginc"
        sampler2D _MainTex, _SWSlab, _SWCladding;
        half4 _Color;
        half _Glossiness, _Metallic, _TileMetres, _Yard;
        struct Input { float2 uv_MainTex; float3 worldPos; float3 worldNormal; };

        void surf(Input IN,inout SurfaceOutputStandard o)
        {
            float3 p=IN.worldPos;
            half3 n=abs(IN.worldNormal);
            float2 face=float2(n.x>n.z?p.z:p.x,p.y);
            float2 metres=n.y>.68?p.xz:face;
            float2 uv=_TileMetres>0?metres/max(.01,_TileMetres):IN.uv_MainTex;
            half3 c=tex2D(_MainTex,uv).rgb*_Color.rgb;
            half3 pores=tex2D(_SWSlab,metres*.193).rgb;
            half3 stain=tex2D(_SWCladding,metres*float2(.054,.087)).rgb;
            half fade=saturate(1-length(fwidth(metres))*1.6);
            half damp=smoothstep(.55,.69,stain.g*.73+pores.g*.27);
            half gloss=_Glossiness;
            c*=clamp(.95+1.85*(pores.g-.53)+.94*(stain.g-.5),.52,1.52);
            if(_Yard>.5 && n.y>.68){
                float2 a=abs(p.xz);
                if(_Yard<1.5){
                    // Tracks directly below the two crane rails and the
                    // worn yellow safety margins of the central loading ramps.
                    float rail=abs(a.x-22);
                    half bed=1-smoothstep(.36,.59,rail);
                    half iron=1-smoothstep(.056,.127,abs(rail-.27));
                    half wear=smoothstep(.32,.69,pores.g);
                    half gate=step(6.29,a.x)*step(a.x,6.93)*step(a.y,22.1);
                    half bars=step(.49,frac((a.x+a.y)*.74));
                    half paint=gate*bars*fade*wear;
                    half seam=smoothstep(.486,.5,abs(frac(p.z/6)-.5))*fade;
                    c=WardenVerge(c,bed,pores.g,fade);
                    c*=1-.36*seam-.48*bed;
                    c=lerp(c,half3(.29,.32,.34),iron*fade);
                    c=lerp(c,half3(.94,.48,.042),paint);
                    gloss=max(gloss,iron*fade*.6);
                }else if(_Yard<2.5){
                    // Dust is brushed away in the paired quarry ruts.
                    float haul=min(abs(a.y-39),abs(a.x-14.5));
                    half tire=1-smoothstep(.36,.79,abs(haul-1.56+.33*stain.g));
                    half loose=smoothstep(1.9,4.9,haul+2*stain.g);
                    c*=lerp(half3(.81,.69,.60),half3(1.23,1.1,.89),loose)*(1-.28*tire);
                    c=WardenVerge(c,1-loose,pores.g,fade);
                    damp*=.18;
                }else{
                    // Sandbox roads already have authored UVs and markings.
                    c*=half3(.76,.85,.94);
                }
                c*=1-.29*damp;
                gloss=lerp(gloss,.68,damp);
            }else{
                half foot=1-smoothstep(.1,1.85,p.y);
                half rust=saturate((stain.r-stain.b)*3.8)*_Metallic;
                c=lerp(c,half3(.224,.065,.018),rust);
                c*=1-.26*foot-.16*damp;
                // Exposed crowns catch light above the darker, damp wall feet.
                half crown=saturate(IN.worldNormal.y)*(1-foot)*fade;
                c*=1+crown*(.08+.12*pores.g);
                gloss*=1-.6*rust;
            }
            o.Albedo=c;
            o.Smoothness=gloss;
            o.Metallic=_Metallic;
            o.Alpha=1;
        }
        ENDCG
    }
    FallBack "Diffuse"
}
