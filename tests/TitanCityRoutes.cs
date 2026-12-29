// Standalone Mono check. Compile against UnityEngine.CoreModule and the game assembly.
// Exercises a single pilot's steering, without combat, avoidance or visual simulation.
using System;
using UnityEngine;
using TankiIntegration;

static class TitanCityRoutes
{
    const float PilotRadius=1.55f;

    static void Main()
    {
        int trips=0;
        for(int map=0;map<2;map++){
            var beacons=TitanCity.Points(map);
            var spawns=TitanCity.Spawns(map);
            if(beacons.Length!=3 || spawns.Length!=12)throw new Exception("Bad city layout");
            var routes=new TitanRoutes(map,beacons);
            foreach(var goal in beacons)
                if(!TitanCity.Free(map,goal,TitanMatch.Radius))throw new Exception("Obstructed control zone "+map);
            for(int i=0;i<6;i++)
                if((spawns[i]+spawns[i+6]).sqrMagnitude>.01f || spawns[i].z>=0)
                    throw new Exception("Asymmetrical deployments "+map);
            foreach(float dt in new[]{1/60f,1/30f})
            foreach(float speed in new[]{8.3f,4.6f})
            for(int id=0;id<spawns.Length;id++)
            for(int goal=0;goal<beacons.Length;goal++){
                var p=spawns[id];
                if(!TitanCity.Free(map,p,PilotRadius) || !routes.Connected(p,goal) ||
                   !Arrives(map,routes,id,p,goal,beacons[goal],dt,speed))
                    throw new Exception($"Blocked city route {map}/{id}/{goal}, step {dt}, speed {speed}");
                trips++;
            }
        }
        Console.WriteLine($"PASS {trips} city routes from both deployments to the three control zones.");
    }

    static bool Arrives(int map,TitanRoutes routes,int id,Vector3 p,int goal,Vector3 flag,float dt,float speed)
    {
        Vector3 v=Vector3.zero,dest=flag;
        float next=0;
        for(int n=0;n<40/dt;n++){
            if((p-flag).sqrMagnitude<36)return true;
            if((next-=dt)<=0){
                dest=routes.Steer(p,goal,flag);
                next=.18f+id*.004f;
            }
            var d=Vector3.ClampMagnitude(dest-p,1);
            v=Vector3.MoveTowards(v,d*speed,dt*34);
            var step=p+Vector3.right*(v.x*dt);
            if(TitanCity.Free(map,step,PilotRadius))p=step;
            step=p+Vector3.forward*(v.z*dt);
            if(TitanCity.Free(map,step,PilotRadius))p=step;
        }
        return false;
    }
}
