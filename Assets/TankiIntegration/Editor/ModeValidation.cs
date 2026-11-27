using System;
using System.IO;
using UnityEngine;
namespace TankiIntegration.Editor
{
 public static class ModeValidation
 {
  static void Check(bool value,string message){if(!value)throw new Exception("Mode validation: "+message);}
  public static void Build()
  {
   Check(SandboxBattle.TeamWinner(0,0)==-1,"zero-score draw");
   Check(SandboxBattle.TeamWinner(10,10)==-1,"simultaneous team target draw");
   Check(SandboxBattle.TeamWinner(100,100)==-1,"simultaneous control target draw");
   Check(SandboxBattle.TeamWinner(7,6)==0,"friendly lead at time limit");
   Check(SandboxBattle.TeamWinner(6,7)==1,"enemy lead at time limit");
   var point=new SandboxBattle.ControlPoint();
   Check(point.Tick(false,false,8)==-1,"empty neutral point");
   Check(point.Tick(true,false,4)==-1&&Mathf.Approximately(point.control,.5f),"partial capture");
   Check(point.Tick(true,true,20)==-1&&Mathf.Approximately(point.control,.5f),"contested capture freezes");
   Check(point.Tick(true,false,4)==0,"capture after eight seconds");
   Check(point.Tick(false,false,1)==0,"owned empty point scores");
   Check(point.Tick(true,true,1)==-1,"contested owned point does not score");
   Check(point.Tick(false,true,8)==-1,"enemy neutralizes");
   Check(point.Tick(false,true,8)==1,"enemy recaptures");
   Directory.CreateDirectory("Builds");File.WriteAllText("Builds/mode-validation.json","{\"status\":\"PASS\",\"checks\":13,\"scope\":\"team results and control point rules\"}");
   Debug.Log("MODES_VALIDATED: 13 result and capture rules");BrowserBuild.Build();
  }
 }
}
