#include "UnityPBSLighting.cginc"
// Shared by the garage finishes. Both controls default to zero on display models.
half _Wreck, _SpawnShield;
void BattleFinish(inout SurfaceOutputStandard o)
{
    half ash = dot(o.Albedo, half3(.30,.59,.11));
    o.Albedo = lerp(o.Albedo, half3(.12,.088,.072)*ash+.018, _Wreck);
    o.Smoothness = lerp(o.Smoothness,.09,_Wreck);
    o.Metallic = lerp(o.Metallic,.27,_Wreck);
    o.Emission = o.Emission*(1-_Wreck)+half3(.06,.48,.81)*_SpawnShield;
}
