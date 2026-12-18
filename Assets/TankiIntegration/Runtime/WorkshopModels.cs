using System;
using System.Linq;
using UnityEngine;

namespace TankiIntegration
{
    // Only IDs in the installed local manifest can resolve into workshop assets.
    [Serializable]
    public sealed class WorkshopModels
    {
        public string[] ids = Array.Empty<string>();
        static WorkshopModels instance;
        public static WorkshopModels Pack
        {
            get
            {
                if (instance != null) return instance;
                var file = Resources.Load<TextAsset>("LocalWorkshop/manifest");
                return instance = file ? JsonUtility.FromJson<WorkshopModels>(file.text) : new WorkshopModels();
            }
        }
        public static bool Has(string id, string group) =>
            !string.IsNullOrEmpty(id) && id.StartsWith(group + "_", StringComparison.Ordinal) && Array.IndexOf(Pack.ids, id) >= 0;

        public static GameObject Load(string id, string group) =>
            Has(id, group) ? Resources.Load<GameObject>("LocalWorkshop/" + id) : null;

        public static string Bay(int index) => index == 3 ? "Garage_0128_Garage" : index == 4 ? "Garage_0039_Winter" : "";

        public static Transform Mount(Transform hull) => hull.GetComponentsInChildren<Transform>(true)
            .FirstOrDefault(t => t.name == "mount" || t.name == "mount_point");
    }
}
