Shader "Tanki/Warden Steel" {
 Properties {
  _Color("Steel tone",Color)=(.32,.38,.46,1)
  _MainTex("Fine surface",2D)="white"{}
  _Skin("Paint",2D)="white"{}
  _isSkin("Paint enabled",Float)=0
  _Metal("Metal",Range(0,1))=.78
  _Finish("Satin finish",Range(0,1))=.32
 }
 SubShader {
  Tags {"RenderType"="Opaque"}
  CGPROGRAM
  #pragma surface surf Standard fullforwardshadows
  #pragma target 3.0
  sampler2D _MainTex,_Skin;fixed4 _Color;half _isSkin,_Metal,_Finish;
  struct Input {float2 uv_MainTex;};
  void surf(Input IN,inout SurfaceOutputStandard o){
   half grain=tex2D(_MainTex,IN.uv_MainTex*3).r;
   o.Albedo=_Color.rgb*lerp(.88,1.08,grain);
   o.Albedo=lerp(o.Albedo,tex2D(_Skin,IN.uv_MainTex*2).rgb,saturate(_isSkin)*.85);
   o.Metallic=lerp(_Metal,.25,saturate(_isSkin));o.Smoothness=_Finish+grain*.035;o.Occlusion=1;o.Alpha=1;
  }
  ENDCG
 }
 FallBack "Standard"
}
