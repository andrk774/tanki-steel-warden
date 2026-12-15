using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace TankiIntegration.Editor
{
    // Incremental build for gameplay-only changes. Retains authored scenes and previously exported geometry.
    public static class MatchReviewBuild
    {
        public static void Build()
        {
            ArenaSurfaces.Install();
            var report=BuildPipeline.BuildPlayer(new BuildPlayerOptions {
                scenes=EditorBuildSettings.scenes.Where(s=>s.enabled).Select(s=>s.path).ToArray(),
                locationPathName=Path.GetFullPath("Builds/WebGLStaging"),
                target=BuildTarget.WebGL,options=BuildOptions.None
            });
            Debug.Log("WARDEN_MATCH_BUILD "+report.summary.result+" errors="+report.summary.totalErrors+" warnings="+report.summary.totalWarnings);
            if(report.summary.result!=BuildResult.Succeeded)throw new System.Exception("WebGL build failed.");
        }
    }
}
