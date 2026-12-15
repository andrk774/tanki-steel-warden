using UnityEngine;

namespace TankiIntegration
{
    // Applies to visual instances only. The authored prefabs and purchased paints remain intact.
    internal static class BorealFinish
    {
        static Texture2D enamel, steel;
        static Material factory;
        public static Texture2D Swatch => enamel ? enamel : (enamel = Resources.Load<Texture2D>("BorealEnamel"));

        static bool Ready()
        {
            if (factory) return true;
            steel = Resources.Load<Texture2D>("BorealSteel");
            var shader = Resources.Load<Shader>("BorealCoat");
            if (!shader || !shader.isSupported || !steel || !Swatch) return false;
            factory = new Material(shader) { name = "Boreal factory", hideFlags = HideFlags.HideAndDontSave };
            factory.SetTexture("_Enamel", enamel);
            factory.SetTexture("_Steel", steel);
            return true;
        }

        public static void Apply(Renderer renderer, Transform hull, Transform turret,
                                 bool customPaint, MaterialPropertyBlock block)
        {
            if (BorealTrim.FinishGear(renderer)) return;
            var mat = renderer.sharedMaterial;
            if (!mat || !Ready()) return;
            if (mat.name == "Track steel" || mat.name == "Machined edges" || mat.name == "Exposed steel")
            {
                bool track = renderer.name == "Track shoe";
                // Other dark pieces include air vents, hubs and light housings.
                if (!track && mat.name == "Track steel") return;
                block.SetTexture("_MainTex", steel);
                block.SetColor("_Color", track ? new Color(.76f,.78f,.8f) : new Color(.94f,.97f,1f));
                block.SetFloat("_Glossiness", track ? .36f : .48f);
                block.SetFloat("_Metallic", track ? .52f : .68f);
                return;
            }
            bool wheel = renderer.name == "Road wheel";
            if (customPaint && !wheel) return;
            if (mat.name != "Brushed armor" && mat.name != "Satin blue steel") return;
            var part = renderer.transform;
            bool top = turret && part.IsChildOf(turret);
            var root = top ? turret : hull;
            // Stored in part coordinates so the livery turns with the turret and stays aligned across panels.
            block.SetMatrix("_ToPart", root.worldToLocalMatrix * part.localToWorldMatrix);
            bool trim = part.name == "Lower armored hull" || part.name == "Cannon barrel";
            block.SetFloat("_Layer", wheel ? 2f : trim ? 1f : 0f);
            block.SetFloat("_Turret", top ? 1f : 0f);
            renderer.sharedMaterial = factory;
        }

        public static void Thumbnail(Transform part, bool isTurret)
        {
            BorealTrim.Fit(part, part.name, isTurret);
            var block = new MaterialPropertyBlock();
            foreach (var renderer in part.GetComponentsInChildren<Renderer>())
            {
                renderer.GetPropertyBlock(block);
                Apply(renderer, part, isTurret ? part : null, false, block);
                renderer.SetPropertyBlock(block);
            }
        }
    }
}
