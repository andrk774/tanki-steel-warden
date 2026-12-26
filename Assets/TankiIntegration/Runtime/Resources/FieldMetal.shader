Shader "Steel Warden/Field metal" {
 Properties { _Road("Aggregate",2D)="white"{} }
 SubShader {
  Tags { "RenderType"="Opaque" }
  CGPROGRAM
  #pragma surface surf Lambert noforwardadd
  #pragma multi_compile_local __ STEEL_DECK MILL_DECK
  sampler2D _Road,_SWAlloy,_SWSlab;
  struct Input { float4 color : COLOR; float3 worldPos; };

  void surf(Input i,inout SurfaceOutput o) {
   #if defined(MILL_DECK)
   // The coarse aggregate already carries dirt and wear. Retain slab joints
   // and sheen in a single fetch on the mobile foundry floor.
   float2 tile=i.worldPos.xz;
   half3 grain=tex2D(_Road,tile*.11).rgb;
   float2 seamWidth=abs(frac(tile*.25)-.5);
   half groove=smoothstep(.48,.499,max(seamWidth.x,seamWidth.y))*saturate(1-length(fwidth(tile)));
   half wet=smoothstep(.57,.87,grain.g);
   o.Albedo=i.color.rgb*clamp(.54+grain*.98,.55,1.35)*(1-.23*groove-.18*wet);
   o.Emission=half3(.025,.045,.067)*wet+i.color.rgb*i.color.a;
   o.Alpha=1;
   #else
   float3 face=cross(ddy(i.worldPos),ddx(i.worldPos));
   half side=1-saturate(abs(face.y)*rsqrt(max(dot(face,face),1e-16)));
   float2 coord=i.worldPos.xz+i.worldPos.y;
   float2 projection=float2(i.worldPos.x+i.worldPos.z*.67,i.worldPos.y+i.worldPos.z*.74);
   half3 oxide=tex2D(_SWAlloy,projection*.51).rgb;
   half seam=smoothstep(.47,.5,abs(frac(coord.x*.25)-.5))*saturate(1-length(fwidth(coord)));
   o.Albedo=i.color.rgb*(1-.15*seam-.18*side);
   o.Albedo*=clamp(.41+oxide*1.64,.49,1.49);
   #ifdef STEEL_DECK
    half3 fleck=tex2D(_SWSlab,i.worldPos.xz*.18).rgb;
    o.Albedo*=clamp(1+(fleck-.53)*1.47,.52,1.43);
    half3 grain=tex2D(_Road,i.worldPos.xz*.11).rgb;
    half rough=grain.r*.76+grain.g*.7+grain.b*.33;
    half joint=1.0-smoothstep(.018,.052,abs(grain.g-.412));
    half puddle=smoothstep(.64,.88,grain.g);
    half3 sky=half3(.047,.065,.081)*puddle;
    o.Albedo*=1-.24*joint-.29*puddle;
    o.Albedo+=sky*(1-saturate(i.color.a*3));
    o.Albedo*=lerp(.23+rough*.74,1.0,saturate(i.color.a*2));
   #endif
   o.Emission=i.color.rgb*i.color.a*1.45;
   o.Alpha=1;
   #endif
  }
  ENDCG
 }
}
