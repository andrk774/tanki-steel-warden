using System;
using UnityEditor;
using UnityEngine;
namespace TankiIntegration.Editor
{
 public static class TrackValidation
 {
  public static void Validate()
  {
   int count=0;
   foreach(string name in new[]{"Wasp","Hornet","Hunter","Viking","Dictator","Titan","Mammoth","H01","H02","H03","H04","H05","H06"}){
    var root=UnityEngine.Object.Instantiate(Resources.Load<GameObject>("GarageParts/"+name));
    try{
     var belts=root.GetComponentsInChildren<WardenTracks>();if(belts.Length!=2)throw new Exception(name+" needs two belts");
     foreach(var belt in belts){var original=Array.ConvertAll(belt.shoes,t=>t.localPosition);var start=belt.shoes[0].localPosition;
      belt.Move(.05f);if(belt.shoes[0].localPosition.z<=start.z)throw new Exception("Forward tread direction");
      belt.Move(-.05f);for(int i=0;i<original.Length;i++)if(Vector3.Distance(original[i],belt.shoes[i].localPosition)>.001f)throw new Exception("Reverse track drift");
      belt.Move(belt.Perimeter);for(int i=0;i<original.Length;i++)if(Vector3.Distance(original[i],belt.shoes[i].localPosition)>.001f)throw new Exception("Track wrap seam");
      var center=belt.wheels[belt.wheels.Length/2];var rest=center.localPosition;
      belt.Flex(.06f);belt.Move(0);
      if(center.localPosition.y<=rest.y)throw new Exception(name+" bogie did not compress");
      if(!Array.Exists(belt.shoes,t=>t.localPosition.y<.4f && t.localPosition.y>belt.centerHeight-belt.radius+.02f))throw new Exception(name+" belt did not flex");
      belt.ResetFlex();
      if(Vector3.Distance(center.localPosition,rest)>.0001f)throw new Exception(name+" suspension reset");
      foreach(var shoe in belt.shoes)if(shoe.localPosition.y<.01f)throw new Exception("Track clips ground");count++;
     }
     var tank=root.AddComponent<BattleTank>();var chassis=root.AddComponent<BattleChassis>();chassis.Configure(tank,root.transform,root.transform,default,name);
    }finally{UnityEngine.Object.DestroyImmediate(root);}
   }
   Debug.Log("WARDEN_TRACKS_PASS: "+count+" belts; loop, forward, reverse, ground clearance and chassis binding");
  }
  public static void Build(){Validate();BrowserBuild.Build();}
 }
}
