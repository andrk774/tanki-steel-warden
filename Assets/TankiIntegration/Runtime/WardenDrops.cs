using UnityEngine;
using System.IO;

namespace TankiIntegration
{
    // Read the packed mesh set once and share it between all instances.
    internal static class WardenDrops
    {
        static readonly Mesh[] meshes = new Mesh[6];
        static Material material;
        static Vector3 Point(BinaryReader r) => new Vector3(r.ReadSingle(), r.ReadSingle(), r.ReadSingle());

        static bool Load()
        {
            var source = Resources.Load<TextAsset>("WardenDrops");
            var shader = Resources.Load<Shader>("FieldMetal");
            if (!source || !shader || !shader.isSupported) return false;
            using (var reader = new BinaryReader(new MemoryStream(source.bytes)))
            {
                for (int slot = 0; slot < meshes.Length; slot++)
                {
                    int size = reader.ReadUInt16();
                    var faces = new int[reader.ReadUInt16()];
                    var points = new Vector3[size];
                    var normals = new Vector3[size];
                    var colors = new Color32[size];
                    for (int i = 0; i < size; i++)
                    {
                        points[i] = Point(reader);
                        normals[i] = Point(reader);
                        colors[i] = new Color32(reader.ReadByte(),reader.ReadByte(),reader.ReadByte(),reader.ReadByte());
                    }
                    for (int i = 0; i < faces.Length; i++) faces[i] = reader.ReadUInt16();
                    var m = new Mesh {name="WardenDrops " + slot, vertices=points, normals=normals, colors32=colors, triangles=faces};
                    m.UploadMeshData(true);
                    meshes[slot] = m;
                }
            }
            material = new Material(shader);
            return true;
        }

        public static Transform Place(Transform parent, int slot, string label, Vector3 offset)
        {
            if ((uint)slot >= meshes.Length || (!material && !Load())) return null;
            var child = parent.Find(label);
            if (!child)
            {
                child = new GameObject(label).transform;
                child.SetParent(parent,false);
                child.gameObject.AddComponent<MeshFilter>();
                child.gameObject.AddComponent<MeshRenderer>();
            }
            child.localPosition = offset;
            child.GetComponent<MeshFilter>().sharedMesh = meshes[slot];
            var renderer = child.GetComponent<MeshRenderer>();
            renderer.sharedMaterial = material;
            renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            return child;
        }
    }
}
