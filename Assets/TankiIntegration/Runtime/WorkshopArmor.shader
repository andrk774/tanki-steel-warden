Shader "Steel Warden/Workshop Armor"
{
    Properties
    {
        _MainTex ("Detail and paint mask", 2D) = "white" {}
        _Skin ("Paint", 2D) = "white" {}
        _Steel ("Steel grain", 2D) = "gray" {}
        _Dimensions ("Hull width and height", Vector) = (0,0,0,0)
        _isSkin ("Custom paint", Float) = 0
        _Series ("Finish", Float) = 0
        _FinishColor ("Coat", Color) = (.19,.52,.51,1)
        _PaintColor ("Tint", Color) = (1,1,1,1)
        _StripeColor ("Band", Color) = (1,.56,.13,1)
        _LensColor ("Optics", Color) = (.13,.84,1,1)
        _Insignia ("Insignia", Vector) = (0,0,0,0)
        _Belt ("Belt", Float) = 0
        _Travel ("Belt travel", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "DisableBatching"="True" }
        CGPROGRAM
        #pragma surface surf Standard vertex:vert fullforwardshadows addshadow
        #pragma target 3.0
        #include "Resources/WardenFinish.cginc"
        sampler2D _MainTex, _Skin, _Steel;
        float4 _Dimensions;
        half _isSkin, _Belt;
        float _Travel;
        float4 _Stroke;
        fixed4 _PaintColor;
        struct Input { float2 uv_MainTex; float3 pos; };
        void vert(inout appdata_full v, out Input o)
        {
            UNITY_INITIALIZE_OUTPUT(Input,o);
            o.pos = v.vertex.xyz;
            if (_Belt > .5)
            {
                float u = clamp(v.vertex.z * _Stroke.w, -1., 1.);
                float t = 1. - u*u;
                v.vertex.y += lerp(_Stroke.x, _Stroke.z, .5+.5*u) + t*t*(_Stroke.y-.5*(_Stroke.x+_Stroke.z));
            }
        }
        void surf(Input i, inout SurfaceOutputStandard o)
        {
            half4 detail = tex2D(_MainTex, i.uv_MainTex + float2(_Travel,0));
            float2 uv = (i.pos.xz + float2(.46,-.72)*i.pos.y) * .42;
            half stripe = 1-smoothstep(.074,.091,abs(i.pos.x+.18*i.pos.z-.46));
            half3 grain = tex2D(_Steel,uv*1.3).rgb;
            half3 coat = factoryCoat(_FinishColor.rgb,grain,uv);
            coat = lerp(coat,_StripeColor.rgb,stripe)*(.77+grain.g*1.35);
            if (_isSkin>.5) coat = tex2D(_Skin,uv).rgb;
            half3 steel = detail.rgb * 1.65;
            half3 color = lerp(coat,steel,detail.a);
            if (_Dimensions.x>0 && abs(i.pos.x)>.72*_Dimensions.x && _Belt<.5)
            {
                float2 side=float2(i.pos.z*sign(i.pos.x),i.pos.y-.67*_Dimensions.y);
                float segment=clamp(floor(side.x/.63+.5),-1.,1.);
                float2 panel=(side-float2(segment*.63,0))/float2(.56,.28);
                float mark=segment<-.5?_Insignia.y:segment>.5?_Insignia.z:_Insignia.x;
                if (mark>0 && max(abs(panel.x),abs(panel.y))<.5)
                    color=insignia(panel*.476+.75,segment<-.5?9.:segment>.5?10.:8.);
            }
            if (_Belt>.5) color = detail.rgb*1.6;
            half lens = saturate((detail.b-detail.r)*2.3)*saturate(detail.b*2);
            o.Albedo = saturate(color * _PaintColor.rgb);
            o.Emission = _LensColor.rgb * lens * _PaintColor.rgb;
            half film=saturate((.47-i.pos.y)*1.4)*saturate(_Dimensions.x+_Belt);
            o.Albedo=lerp(o.Albedo,half3(.115,.083,.061),film*(.29+.28*grain.g));
            o.Metallic = lerp(.28,.57,detail.a)*(1-.55*film);
            o.Smoothness = _Belt>.5 ? .16 : saturate(lerp(.33,.45,detail.a)+.18*grain.r-.16*film);
            o.Alpha = 1;
        }
        ENDCG
    }
    Fallback "Standard"
}
