using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace HybridScenery
{
    // The owner is a road pool or a battle. Shared assets belong to Unity.
    internal sealed class HybridProps
    {
        readonly Dictionary<string,Material> paints = new Dictionary<string,Material>();
        readonly Dictionary<string,Mesh> meshes = new Dictionary<string,Mesh>();
        const string Root = "Hybrid5/";

        Material Paint(string name)
        {
            if (paints.TryGetValue(name,out var cached)) return cached;
            var shader = Resources.Load<Shader>(Root+"Landmark");
            if (!shader || !shader.isSupported) return null;
            var color = name.Length == 0 ? Texture2D.whiteTexture : Resources.Load<Texture2D>(Root+name);
            if (!color) return null;
            return paints[name] = new Material(shader) {mainTexture=color, enableInstancing=true};
        }

        internal void Place(Transform parent,string name,Vector3 position,float yaw,float scale,bool simple)
        {
            int first = simple ? 1 : 0;
            var lods = new LOD[3-first];
            var root = new GameObject("Exhibit "+name);
            root.transform.SetParent(parent,false);
            root.transform.localPosition=position;
            root.transform.localRotation=Quaternion.Euler(0,yaw,0);
            root.transform.localScale=Vector3.one*scale;
            var group = root.AddComponent<LODGroup>();
            for(int i=first;i<3;i++)
            {
                string key=name+i;
                if(!meshes.TryGetValue(key,out var mesh))
                    meshes[key]=mesh=Resources.Load<Mesh>(Root+key);
                var paint=Paint(i==0 ? name : "");
                if(!mesh || !paint)
                {
                    Debug.LogWarning("Missing hybrid scenery resource "+key);
                    Object.Destroy(root);
                    return;
                }
                var child=new GameObject(key);
                child.transform.SetParent(root.transform,false);
                child.AddComponent<MeshFilter>().sharedMesh=mesh;
                var r=child.AddComponent<MeshRenderer>();
                r.sharedMaterial=paint;
                r.shadowCastingMode=ShadowCastingMode.Off;
                r.receiveShadows=false;
                r.lightProbeUsage=LightProbeUsage.Off;
                r.reflectionProbeUsage=ReflectionProbeUsage.Off;
                r.motionVectorGenerationMode=MotionVectorGenerationMode.ForceNoMotion;
                float threshold=i==0 ? .235f : i==1 ? (simple ? .135f : .092f) : (simple ? .037f : .019f);
                lods[i-first]=new LOD(threshold,new Renderer[]{r});
            }
            group.SetLODs(lods);
            group.RecalculateBounds();
        }

        internal void Dispose()
        {
            foreach(var paint in paints.Values) if(paint) Object.Destroy(paint);
            paints.Clear();
            meshes.Clear();
        }
    }
}
