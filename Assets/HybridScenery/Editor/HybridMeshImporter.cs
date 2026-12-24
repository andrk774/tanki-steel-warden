using System.IO;
using UnityEditor.AssetImporters;
using UnityEngine;

[ScriptedImporter(1,"hybmesh")]
public sealed class HybridMeshImporter : ScriptedImporter
{
    public override void OnImportAsset(AssetImportContext ctx)
    {
        using (var input = new BinaryReader(File.OpenRead(ctx.assetPath)))
        {
            if (input.ReadUInt32() != 0x31425948) throw new InvalidDataException(ctx.assetPath);
            int count = input.ReadUInt16(), faces = input.ReadUInt16();
            if (count == 0 || faces == 0 || input.BaseStream.Length != 8L + 13L * count + 6L * faces)
                throw new InvalidDataException(ctx.assetPath);
            string name = Path.GetFileNameWithoutExtension(ctx.assetPath);
            bool textured = name.EndsWith("0");
            var positions = new Vector3[count];
            var normals = new Vector3[count];
            var colors = new Color32[count];
            var uv = new Vector2[count];
            for (int i = 0; i < count; i++)
            {
                positions[i] = new Vector3(input.ReadInt16(),input.ReadInt16(),input.ReadInt16()) / 30000f;
                normals[i] = new Vector3(input.ReadSByte(),input.ReadSByte(),input.ReadSByte()).normalized;
                if (textured)
                {
                    uv[i] = new Vector2(input.ReadUInt16(),input.ReadUInt16()) / 65535f;
                    colors[i] = new Color32(255,255,255,255);
                }
                else colors[i] = new Color32(input.ReadByte(),input.ReadByte(),input.ReadByte(),input.ReadByte());
            }
            var indices = new int[faces*3];
            for (int i = 0; i < indices.Length; i++)
            {
                indices[i] = input.ReadUInt16();
                if (indices[i] >= count) throw new InvalidDataException(ctx.assetPath);
            }
            var mesh = new Mesh {name = name, vertices = positions, normals = normals,
                                 uv = uv, colors32 = colors, triangles = indices};
            mesh.RecalculateBounds();
            mesh.UploadMeshData(true);
            ctx.AddObjectToAsset("Mesh",mesh);
            ctx.SetMainObject(mesh);
        }
    }
}
