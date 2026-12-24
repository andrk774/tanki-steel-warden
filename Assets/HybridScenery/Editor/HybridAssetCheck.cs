using UnityEngine;
using UnityEditor;
using System;

public static class HybridAssetCheck
{
    [MenuItem("Tools/Hybrid scenery/Check imported assets")]
    public static void Run()
    {
        const string root = "Hybrid5/";
        var shader = Resources.Load<Shader>(root+"Landmark");
        if (!shader || ShaderUtil.ShaderHasError(shader)) throw new Exception("Hybrid shader failed");
        int[] total=new int[3];
        foreach (string key in new[]{"Hunter","Titan","Robot","Crane","Palace"})
        {
            var color=Resources.Load<Texture2D>(root+key);
            if(!color || color.width>512 || color.mipmapCount<2) throw new Exception(key+" texture");
            int last=int.MaxValue;
            for(int i=0;i<3;i++)
            {
                var mesh=Resources.Load<Mesh>(root+key+i);
                if(!mesh || mesh.subMeshCount!=1 || mesh.bounds.size.sqrMagnitude<.1f)
                    throw new Exception(key+i+" mesh or bounds");
                int count=(int)mesh.GetIndexCount(0)/3;
                if(count<=0 || count>=last)throw new Exception(key+i+" LOD order");
                last=count;
                total[i]+=count;
            }
        }
        if(total[1]>19000 || total[2]>7000)throw new Exception("Mobile triangle budget exceeded");
        Debug.Log("Hybrid scenery OK. Triangle totals "+string.Join(", ",total));
    }
}
