using UnityEngine;
namespace TankiIntegration {
 public static class ConceptSeries {
  public static readonly string[] Hulls={"H01","H02","H03","H04","H05","H06"};
  public static readonly string[] Guns={"T01","T02","T03","T04","T05","T06"};
  public static string HullBase(string id){switch(id){case "H01":return "Wasp";case "H02":return "Hunter";case "H03":return "Mammoth";case "H04":return "Hornet";case "H05":return "Titan";case "H06":return "Viking";default:return id;}}
  public static string WeaponBase(string id){switch(id){case "T01":return "Smoky";case "T02":case "T06":return "Twins";case "T03":return "Railgun";case "T04":return "Firebird";case "T05":return "M65 Vulcan";default:return id;}}
  public static bool Contains(string id)=>System.Array.IndexOf(Hulls,id)>=0||System.Array.IndexOf(Guns,id)>=0;
 }
}
