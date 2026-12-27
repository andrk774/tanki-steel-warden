using UnityEngine;

namespace TankiIntegration
{
    // The two original practice ranges render Unity Terrain, outside the
    // SandboxBattle pipeline. Leave TerrainData and all terrain colliders alone.
    [DisallowMultipleComponent]
    public sealed class LegacyGround : MonoBehaviour
    {
        Terrain land;
        Material original, finish;

        public static void Install()
        {
            foreach(var tile in Terrain.activeTerrains)
            {
                string scene=tile.gameObject.scene.name;
                if((scene!="Level 1" && scene!="Level 2") || tile.GetComponent<LegacyGround>())continue;
                var shader=Resources.Load<Shader>("PracticeSurface");
                bool ridge=scene=="Level 2";
                var verge=Resources.Load<Texture2D>("WorldArt/Meadow");
                var road=Resources.Load<Texture2D>(ridge?"WorldArt/Cliff":"WorldArt/Asphalt");
                if(!shader || !shader.isSupported || !verge || !road || !tile.terrainData)continue;
                var owner=tile.gameObject.AddComponent<LegacyGround>();
                owner.land=tile;
                owner.original=tile.materialTemplate;
                var mat=owner.finish=new Material(shader){name=scene+" terrain finish"};
                mat.SetTexture("_Verge",verge);
                mat.SetTexture("_Track",road);
                mat.SetFloat("_Ridge",ridge?1:0);
                // The entry strip is anchored at the authored start facing east.
                var spawn=GameObject.Find("PlayerSpawnLocation");
                var at=spawn?spawn.transform.position:new Vector3(ridge?72:82.8f,0,ridge?77.8f:75.6f);
                mat.SetVector("_RangeOrigin",new Vector4(at.x,at.z,0,0));
                tile.materialTemplate=mat;
                var extents=tile.terrainData.size*.5f;
                var ring=new FieldArt.Parts();
                ArenaRidges.Build(ring,Vector3.zero,ridge?"mesa":"forest",PilotControls.Compact);
                var backdrop=ring.Build(owner.transform,"Practice escarpment");
                backdrop.localPosition=new Vector3(extents.x,at.y-tile.transform.position.y,extents.z);
                // Place the innermost toe beyond the corners of this Terrain.
                var radius=new Vector2(extents.x,extents.z).magnitude/80f;
                backdrop.localScale=Vector3.one*radius;
            }
        }

        void OnDestroy()
        {
            if(land && land.materialTemplate==finish)land.materialTemplate=original;
            if(finish)Destroy(finish);
        }
    }
}
