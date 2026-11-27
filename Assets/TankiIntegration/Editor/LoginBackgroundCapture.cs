using System.IO;
using System.Linq;
using System.Reflection;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace TankiIntegration.Editor
{
    public static class LoginBackgroundCapture
    {
        public static void Capture()
        {
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var menu = new GameObject("Capture").AddComponent<GarageMenu>();
            menu.interfaceFont = Resources.GetBuiltinResource<Font>("Arial.ttf");
            typeof(GarageMenu).GetMethod("BuildHangar", BindingFlags.Instance | BindingFlags.NonPublic).Invoke(menu, null);
            var model = GameObject.Find("Tank display").transform;
            var hull = Object.Instantiate(Resources.Load<GameObject>("GarageParts/Titan"), model);
            var mount = hull.GetComponentsInChildren<Transform>(true).FirstOrDefault(t => t.name == "mount" || t.name == "mount_point");
            var turret = Object.Instantiate(Resources.Load<GameObject>("GarageParts/Smoky"), hull.transform);
            turret.transform.position = mount ? mount.position : hull.transform.position + Vector3.up;
            var renderers = model.GetComponentsInChildren<Renderer>();
            var bounds = renderers[0].bounds;
            foreach (var r in renderers) bounds.Encapsulate(r.bounds);
            model.localScale = Vector3.one * (7.5f / Mathf.Max(bounds.size.x, bounds.size.z));
            bounds = renderers[0].bounds;
            foreach (var r in renderers) bounds.Encapsulate(r.bounds);
            model.position += new Vector3(-bounds.center.x, 1.18f - bounds.min.y, -bounds.center.z);
            var camera = GameObject.Find("Garage Camera").GetComponent<Camera>();
            var target = new RenderTexture(960, 540, 24);
            var image = new Texture2D(960, 540, TextureFormat.RGB24, false);
            camera.targetTexture = target;
            string folder = Path.GetFullPath("../.qa/login-frames");
            Directory.CreateDirectory(folder);
            for (int i = 0; i < 72; i++)
            {
                float phase = i * Mathf.PI * 2 / 72;
                camera.transform.position = new Vector3(11.5f + Mathf.Sin(phase) * .65f, 8.5f + Mathf.Cos(phase) * .12f, 16.15f);
                camera.transform.LookAt(new Vector3(-1.5f, 1.5f, 0));
                camera.Render(); RenderTexture.active = target;
                image.ReadPixels(new Rect(0, 0, 960, 540), 0, 0); image.Apply();
                File.WriteAllBytes(Path.Combine(folder, i.ToString("D3") + ".png"), image.EncodeToPNG());
            }
            RenderTexture.active = null; camera.targetTexture = null;
            Object.DestroyImmediate(image); Object.DestroyImmediate(target);
            Debug.Log("LOGIN_ANIMATION_CAPTURED");
        }
    }
}
