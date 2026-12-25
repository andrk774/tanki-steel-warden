using System.Collections.Generic;
using UnityEngine;

namespace TankiIntegration
{
    // One visual mesh for the works. The source arena still owns all collisions and navigation.
    internal sealed class FoundryArt : MonoBehaviour
    {
        const int Bay = 0, Steel = 1, Paint = 2, Beacon = 3;
        Mesh mesh;
        Material[] materials;

        public static void Install()
        {
            var terrain = GameObject.Find("FoundryBattle terrain");
            if (!terrain) return;
            var works = new GameObject("Foundry architecture");
            works.transform.SetParent(terrain.transform, true);
            works.AddComponent<FoundryArt>().Build(terrain.transform);
        }

        void Build(Transform terrain)
        {
            var vertices = new List<Vector3>();
            var uv = new List<Vector2>();
            var triangles = new[] { new List<int>(), new List<int>(), new List<int>(), new List<int>() };

            // Winding follows the cross product of the local horizontal and vertical axes.
            void Panel(int part, Vector3 origin, Vector3 across, Vector3 up, int repeats = 1)
            {
                int v = vertices.Count;
                vertices.Add(origin);
                vertices.Add(origin + across);
                vertices.Add(origin + across + up);
                vertices.Add(origin + up);
                uv.Add(Vector2.zero);
                uv.Add(new Vector2(repeats, 0));
                uv.Add(new Vector2(repeats, 1));
                uv.Add(Vector2.up);
                var t = triangles[part];
                t.Add(v); t.Add(v+1); t.Add(v+2);
                t.Add(v); t.Add(v+2); t.Add(v+3);
            }

            void Block(int part, Vector3 centre, float w, float h, float d, int bays = 1)
            {
                var x = Vector3.right*w;
                var z = Vector3.forward*d;
                var y = Vector3.up*h;
                Vector3 a = centre - (x+z)*.5f;
                Panel(part, a+z, x, y, bays);
                Panel(part, a+x, -x, y, bays);
                Panel(part, a, z, y, Mathf.Max(1, Mathf.RoundToInt(d/h)));
                Panel(part, a+x+z, -z, y, Mathf.Max(1, Mathf.RoundToInt(d/h)));
                Panel(part==Beacon?Beacon:Steel, a+y+z, x, -z);
            }

            void Band(Vector3 centre, float radius, float height, int part)
            {
                const int sides = 28;
                Vector3 prev = centre + Vector3.forward*radius;
                for (int i = 1; i <= sides; ++i)
                {
                    float t = Mathf.PI*2*i/sides;
                    Vector3 next = centre + new Vector3(Mathf.Sin(t)*radius, 0, Mathf.Cos(t)*radius);
                    Panel(part, prev, next-prev, Vector3.up*height);
                    prev = next;
                }
            }

            foreach (Transform child in terrain)
            {
                var p = child.position;
                if (child.name == "Ramp")
                {
                    // Local top face of the actual sloped box, no new collision or realtime lights.
                    float downhill=child.forward.y<0?1:-1;
                    foreach(int side in new[]{-1,1}){
                        // Twin broken tread marks on each climb, batched with the ramp trim.
                        for(int i=0;i<23;i++){
                            var tread=child.TransformPoint(new Vector3(side*.093f,.538f,.46f-.04f*i));
                            Panel(Steel,tread-child.right*.34f,child.right*.68f,-child.forward*.2f);
                        }
                        for(int i=0;i<9;i++){
                            var at=child.TransformPoint(new Vector3(side*.455f-.011f,.56f,.48f-.11f*i));
                            Panel(Paint,at,child.right*.32f,-child.forward*.95f);
                        }
                        var post=child.TransformPoint(new Vector3(side*.515f,.5f,.435f*downhill));
                        Block(Steel,post,.36f,1.25f,.36f);
                        Block(Beacon,post+Vector3.up*.78f,.41f,.16f,.41f);
                        Block(Beacon,post+Vector3.up*1.1f,.52f,.33f,.52f);
                    }
                }
                else if (child.name == "Cargo container")
                {
                    // Follow the existing footprint. The ribs remain visible outside the cladding.
                    var size = child.lossyScale;
                    var basePoint = p - Vector3.up*(size.y*.5f);
                    Block(Bay, basePoint, size.x+.05f, size.y+.03f, size.z+.05f);
                    Block(Steel, basePoint+Vector3.up*size.y, size.x+.18f, .22f, size.z+.18f);
                    foreach (int side in new[] {-1,1})
                    {
                        Vector3 end = basePoint + Vector3.forward*(side*(size.z*.5f+.04f));
                        Block(Steel, end+Vector3.up*.05f, 2.7f, 2.66f, .12f);
                        Block(Paint, end+Vector3.up*2.71f, 2.9f, .14f, .16f);
                        for (int k=0;k<7;k++)
                            Block(Steel, end+Vector3.up*(k*.34f+.23f), 2.52f, .065f, .17f);
                    }
                }
                else if (child.name == "Industrial silo")
                {
                    float r = child.lossyScale.x*.5f+.065f;
                    Band(p+Vector3.up*3.6f, r, .82f, Paint);
                    for (int h=-5; h<=5; h+=2) Band(p+Vector3.up*h, r+.03f, .16f, Steel);
                }
            }

            // Paint only the central traffic lanes. No barriers across the exits.
            foreach (int sign in new[] {-1,1})
            {
                for (int i=-7;i<=7;i++)
                    Panel(Paint, new Vector3(sign*15,.028f,i*7+2), Vector3.right*.17f, Vector3.back*4);
                for (int i=-4;i<=4;i++)
                    Panel(Paint, new Vector3(i*11-3,.028f,sign*38), Vector3.right*6, Vector3.back*.2f);

                // All skyline buildings sit beyond the 600 m ground plane.
                for (int i=-4;i<=4;i++)
                {
                    int j = (i+4)*3 + sign;
                    float h = 26 + Mathf.Abs(j*7%25);
                    float d = (336 + Mathf.Abs(j*11%24))*sign;
                    var row = new Vector3(i*76, -4, d);
                    var column = new Vector3(d, -4, i*76);
                    Block(Bay, row, 72, h, 38, 4);
                    Block(Bay, column, 38, h*.83f, 74, 2);
                    Block(Steel, row+Vector3.up*h, 73, 2, 39);
                    Block(Steel, column+Vector3.up*(h*.83f), 39, 2, 75);
                    if (i%2 != 0) continue;
                    foreach (Vector3 site in new[] { row, column })
                    {
                        Block(Steel, site+Vector3.up*(h-10), 39, 18, 26);
                        for (int k=0;k<2;k++)
                        {
                            var stack = site + new Vector3(12*k-8,h+7,0);
                            float height = 21 + 8*k;
                            Block(Steel, stack, 5, height, 5);
                            Block(Paint, stack+Vector3.up*(height-6), 5.2f, 3, 5.2f);
                        }
                    }
                }
            }

            mesh = new Mesh { name = "Foundry exterior" };
            mesh.SetVertices(vertices);
            mesh.SetUVs(0, uv);
            mesh.subMeshCount = triangles.Length;
            for (int i=0; i<triangles.Length; i++) mesh.SetTriangles(triangles[i], i);
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();
            mesh.UploadMeshData(true);
            var standard = Shader.Find("Standard");
            materials = new[] {
                new Material(standard) { mainTexture = Resources.Load<Texture2D>("WorldArt/Factory") },
                new Material(standard) { color = new Color(.21f,.26f,.3f) },
                new Material(standard) { color = new Color(.95f,.51f,.09f) },
                new Material(standard) { color = new Color(1,.77f,.18f) }
            };
            materials[Beacon].EnableKeyword("_EMISSION");
            materials[Beacon].SetColor("_EmissionColor",new Color(1,.58f,.07f));
            foreach (var surface in materials) surface.SetFloat("_Glossiness", .23f);
            gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            var renderer = gameObject.AddComponent<MeshRenderer>();
            renderer.sharedMaterials = materials;
            renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        }

        void OnDestroy()
        {
            if (mesh) Destroy(mesh);
            if (materials != null) foreach (var surface in materials) Destroy(surface);
        }
    }
}
