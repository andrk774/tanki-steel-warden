using System;
using System.Reflection;
using UnityEngine;
using UnityEngine.Rendering;

namespace TankiIntegration.Editor
{
    // Batch entry point: -executeMethod TankiIntegration.Editor.TitanTests.Run
    // No scenes, saves, package test runner or Android device required.
    public static class TitanTests
    {
        static int assertions, routes;
        static void Check(bool ok,string reason)
        {
            if(!ok)throw new InvalidOperationException("TITAN40 failure: "+reason);
            assertions++;
        }

        public static void Run()
        {
            assertions=routes=0;
            Capture();
            Feedback();
            var sample=new RangeTrace();
            sample.Hit(11,1);sample.Hit(12,1.5f);sample.Hit(25,2);
            Check(sample.first==1&&sample.hits[0]==1&&sample.hits[1]==1&&sample.hits[2]==1,"range split");
            float light=RangeTrace.Settle("Wasp"),heavy=RangeTrace.Settle("Mammoth");
            for(int n=0;n<5;n++)Check(light>0&&heavy>light&&RangeTrace.Settle("Wasp")==light&&RangeTrace.Settle("Mammoth")==heavy,"stable aim");
            Debug.Log("BENCH 5x Wasp="+light+" Mammoth="+heavy);
            for(int n=0;n<3;n++){
                float hold=0,d=BattleCamera.ObserverDistance(11,4,4,.05f,ref hold);
                Check(d<=4 && BattleCamera.ObserverDistance(d,11,11,.15f,ref hold)==d,"wall");
                Check(BattleCamera.ObserverDistance(d,11,11,.16f,ref hold)>d,"release");
            }
            Check(TitanOps.TrailLife(true,4)<TitanOps.TrailLife(false,4)&&TitanOps.TrailLife(false,4)<TitanOps.TrailLife(false,12),"short trail");
            Check(TitanRoutes.Cost(40,4.6f,false,4)>TitanRoutes.Cost(40,8.3f,false,4)&&TitanRoutes.Cost(40,8.3f,true,.5f)>40,"drive and switch");
            CameraValidation.Validate();
            Scoring();
            Damage();
            for(int map=0;map<2;map++)Navigation(map);
            Geometry();
            Debug.Log("TITAN40 PASS | "+assertions+" assertions | "+routes+
                " spawn-beacon routes | capture, scoring, damage, respawn, maps, rig, LOD");
        }

        static void Feedback()
        {
            var stats=new TitanOps.FrameStats();
            for(int i=1;i<=100;i++)stats.Add(i*.001);
            Check(stats.Percentile(95)==95&&stats.Percentile(99)==99&&stats.ToString().EndsWith("=50"),"frame histogram");
            stats.Clear();Check(stats.ToString()=="n/a","unavailable timings");
            Check(SandboxBattle.PassEdge(new Vector3(.5f,.5f,-1),-1,out _).x<200,"pass behind left");
            Check(SandboxBattle.PassEdge(new Vector3(.5f,.5f,-1),1,out _).x>1400,"pass behind right");
            Check(SandboxBattle.PassEdge(new Vector3(.5f,.8f,1),1,out _).y<300,"high pass");
            Check(SandboxBattle.PassEdge(new Vector3(.5f,.1f,1),1,out _).y>650,"low pass");
            for(int trial=0;trial<20;trial++){
                int own=trial%3,enemy=(own+1)%3;
                var match=new TitanMatch();var cover=new int[3];
                match.points[own].Advance(1,0,5);
                match.points[enemy].Advance(2,1,1);
                int duties=0;
                for(int bot=0;bot<5;bot++){
                    var dist=new float[]{24+trial,34+bot,48-trial};
                    int goal=match.Assign(0,0,cover,dist,out var duty);
                    cover[goal]++;duties|=1<<(int)duty;
                }
                Check(duties==7&&cover[own]>0,"three roles including guard "+trial);
                Check(match.Assign(0,own,new int[3],new float[]{float.PositiveInfinity,10,5},out _)!=0,"skip unreachable goal");
            }
            // Test actual city colliders and a low artificial ceiling on the same physics layer.
            for(int map=0;map<2;map++){
                var root=new GameObject("QA skywalk");
                try{
                    TitanCity.Build(root.transform,map);
                    Physics.SyncTransforms();
                    float z=map==0?18:19;
                    foreach(float offset in new[]{-6f,-2f,0f}){
                        var floor=new Vector3(0,0,z+offset);
                        for(int i=0;i<6;i++){
                            Vector3 body=floor+Vector3.up*1.65f,port=floor+new Vector3((i%2==0?-1:1)*1.5f,3.2f,1);
                            Vector3 speed=TitanOps.LaunchVelocity(Vector3.forward*32,Vector3.right,i);
                            Check(!TitanOps.LaunchBlocked(body,port,speed,floor+Vector3.forward*32,Vector3.zero),"tall skywalk shouldn't block "+map+"/"+offset+"/"+i);
                        }
                    }
                    var beam=new GameObject("QA beam");beam.transform.SetParent(root.transform);
                    beam.layer=SandboxBattle.WorldLayer;
                    beam.transform.position=new Vector3(-1.5f,4.25f,z);
                    beam.AddComponent<BoxCollider>().size=new Vector3(2,.12f,4);
                    Physics.SyncTransforms();
                    for(int i=0;i<6;i++){
                        var body=new Vector3(0,1.65f,z);
                        var port=new Vector3((i%2==0?-1:1)*1.5f,3.2f,z);
                        var speed=TitanOps.LaunchVelocity(Vector3.forward*32,Vector3.right,i);
                        Check(TitanOps.LaunchBlocked(body,port,speed,new Vector3(0,0,z+32),Vector3.zero)==(i%2==0),"partial launch obstruction");
                    }
                }finally{UnityEngine.Object.DestroyImmediate(root);}
            }
        }

        static void Capture()
        {
            var point=new TitanMatch.Point();
            Check(point.owner==-1 && point.progress==0,"beacon must start neutral");
            Check(point.Advance(1,0,2)==-1 && point.progress==.5f,"partial blue progress");
            point.Advance(0,0,1);
            Check(point.progress==.5f && !point.contested,"empty zone preserves progress");
            point.Advance(2,1,5);
            Check(point.progress==.5f && point.contested,"contested zone must freeze");
            Check(point.Advance(1,0,2)==0 && point.owner==0,"blue capture");
            Check(point.Advance(4,0,1)==-1 && point.progress==1,"no duplicate claim");
            Check(point.Advance(0,1,4)==-1 && point.progress==0 && point.owner==-1,"red neutralises blue");
            Check(point.Advance(0,1,4)==1 && point.owner==1,"red capture");
            Check(point.Advance(1,0,4)==-1 && point.owner==-1,"blue neutralises red");
            point.Advance(3,0,1);
            Check(Mathf.Approximately(point.progress,.4f),"three-pilot capture bonus");
            point.Advance(6,0,1);
            Check(Mathf.Approximately(point.progress,.8f),"capture bonus capped");
        }

        static void Scoring()
        {
            var match=new TitanMatch();
            Check(match.points.Length==3 && !match.Finished,"three beacons");
            match.points[0].Advance(1,0,4);
            match.points[1].Advance(0,1,4);
            match.points[2].Advance(1,0,4);
            match.points[1].Advance(1,1,1);
            match.Step(.75f);
            Check(match.score[0]==0 && match.score[1]==0,"no fractional points");
            match.Step(.25f);
            Check(match.score[0]==2 && match.score[1]==0,"contested beacon cannot score");
            match.points[1].Advance(0,0,1);
            match.Step(2);
            Check(match.score[0]==6 && match.score[1]==2,"elapsed scoring ticks");
            match.score[0]=TitanMatch.Limit-2;
            match.Step(1);
            Check(match.Finished && match.Result==0,"blue score victory");
            float stopped=match.remaining;
            match.Step(5);
            Check(match.remaining==stopped && match.score[0]==TitanMatch.Limit,"end freezes score and timer");
            match=new TitanMatch();
            match.Step(TitanMatch.TimeLimit);
            Check(match.Finished && match.Result==-1 && match.remaining==0,"draw on timeout");
            match=new TitanMatch();
            match.remaining=.125f;
            match.score[1]=1;
            match.Step(.25f);
            Check(match.Finished && match.Result==1 && match.remaining==0,"red wins on timeout");
        }

        static void Damage()
        {
            var suit=new TitanMatch.Suit();
            suit.Reset();
            int life=suit.generation;
            float healthy=suit.Speed;
            Check(!suit.Down && suit.protect>0 && suit.wait==0,"new suit");
            Check(suit.Hit(900,true,2)==0 && suit.hp==TitanMatch.Suit.Hull,"spawn protection");
            suit.protect=0;
            Check(suit.Hit(-10,false,1)==0 && suit.hp==TitanMatch.Suit.Hull,"reject negative damage");
            Check(suit.Hit(40,true,2)==40 && suit.armour==TitanMatch.Suit.Plate-40 &&
                suit.hp==TitanMatch.Suit.Hull && suit.pod==TitanMatch.Suit.Pod,"plate absorbs a high shot");
            suit.Hit(suit.armour+7,true,1.5f);
            Check(suit.armour==0 && suit.hp==TitanMatch.Suit.Hull-7,"excess damage reaches hull");
            suit.Repair();
            Check(suit.hp==TitanMatch.Suit.Hull && suit.armour==TitanMatch.Suit.Plate,"repair cannot overfill");
            suit.Hit(TitanMatch.Suit.Pod,false,1.95f);
            Check(suit.pod==0 && suit.armour==TitanMatch.Suit.Plate && suit.Speed==healthy,
                "high rear shot disables rack through intact front armour");
            suit.Hit(TitanMatch.Suit.Legs,false,.9f);
            Check(suit.legs==0 && suit.Speed<healthy,"drive failure reduces speed");
            int hp=suit.hp;
            suit.Repair();
            Check(suit.hp==hp+110 && suit.pod==TitanMatch.Suit.Pod && suit.legs==TitanMatch.Suit.Legs &&
                suit.Speed==healthy,"repair restores both modules");
            hp=suit.hp;
            Check(suit.Hit(9999,false,1.5f)==hp && suit.Down && suit.wait==TitanMatch.Respawn,"lethal hit");
            suit.Repair();
            Check(suit.Down && suit.Hit(5,false,1)==0,"repair and repeat hits ignore wreck");
            suit.Reset();
            Check(suit.hp==TitanMatch.Suit.Hull && suit.generation==life+1 && suit.wait==0 &&
                suit.protect>0 && suit.armour==TitanMatch.Suit.Plate,"respawn resets state");
        }

        static void Navigation(int map)
        {
            var goals=TitanCity.Points(map);
            var spawn=TitanCity.Spawns(map);
            var field=new TitanRoutes(map,goals);
            string name=TitanCity.Title(map);
            Check(spawn.Length==TitanMatch.Size && spawn.Length==12 && goals.Length==3,name+" team sizes");
            Check(!TitanCity.Free(map,new Vector3(TitanCity.HalfWidth,0,0),1.55f),name+" outer boundary");
            foreach(var g in goals)Check(TitanCity.Free(map,g,1.68f),name+" beacon inside cover");
            for(int i=0;i<spawn.Length;i++){
                Vector3 start=spawn[i];
                string label=name+" spawn "+i;
                Check(TitanCity.Free(map,start,1.68f),label+" inside building");
                if(i<6)Check(start==-spawn[i+6],label+" unbalanced deployment");
                for(int j=0;j<i;j++)Check((spawn[j]-start).sqrMagnitude>3.1f*3.1f,label+" overlaps "+j);
                for(int k=0;k<goals.Length;k++){
                    Check(field.Connected(start,k),label+" cannot reach "+k);
                    var first=field.Steer(start,k,goals[k]);
                    Check((first-start).sqrMagnitude>.001f && TitanCity.Free(map,first,1.55f),
                        label+" invalid steering waypoint to "+k);
                    routes++;
                }
            }
        }

        // Runtime visual types are internal to Assembly-CSharp. Keep them private to the
        // game and inspect their generated geometry directly in the editor assembly.
        static void Geometry()
        {
            var runtime=typeof(TitanMatch).Assembly;
            var forge=runtime.GetType("TankiIntegration.TitanForge",true);
            var rig=runtime.GetType("TankiIntegration.TitanRig",true);
            const BindingFlags scope=BindingFlags.NonPublic|BindingFlags.Static;
            var cast=forge.GetMethod("Cast",scope);
            Type kind=cast.GetParameters()[0].ParameterType;
            Mesh Part(string id)=>(Mesh)cast.Invoke(null,new[]{Enum.Parse(kind,id)});
            foreach(string name in Enum.GetNames(kind)){
                Mesh m=Part(name);
                Check(m && m==Part(name),name+" mesh cache");
                Check(m.vertexCount>0 && m.vertexCount<65536 && m.subMeshCount==1 &&
                    m.GetIndexCount(0)%3==0 && m.bounds.size.sqrMagnitude>.00001f,name+" mesh limits");
                Check(m.GetVertexAttributeDimension(VertexAttribute.TexCoord0)==3 &&
                    m.HasVertexAttribute(VertexAttribute.Normal),name+" palette and lighting");
            }
            uint Tris(string name)=>Part(name).GetIndexCount(0)/3;
            uint near=Tris("Walker")+Tris("CrownGun")+
                2u*(Tris("Thigh")+Tris("Shin")+Tris("Foot")+Tris("Strut")+Tris("Jack"));
            uint far=Tris("WalkerFar")+Tris("CrownFar");
            Check(near<=7000 && far<near/5,"mobile triangle budget");
            Check(Tris("CrownGunWreck")<Tris("CrownGun"),"lost rocket banks");
            Check(Tris("ExposedShin")<Tris("Shin"),"broken knee guard");
            Check(Part("CrownGun").bounds.max.z>3,"integrated gun length");
            var obj=new GameObject("Titan QA");
            try{
                var tank=obj.AddComponent<BattleTank>();
                tank.enabled=false;tank.player=true;
                tank.health=tank.maxHealth=TitanMatch.Suit.Hull;
                var visual=new GameObject("Detailed tank").transform;
                visual.SetParent(obj.transform,false);
                tank.turret=new GameObject("Aim").transform;
                tank.turret.SetParent(visual,false);
                tank.turret.localPosition=Vector3.up*1.58f;
                rig.GetMethod("Sync",scope).Invoke(null,new object[]{tank,1,0f});
                var damage=rig.GetMethod("Damage",scope);
                var port=rig.GetMethod("RocketPort",scope);
                var ports=new Vector3[8];
                tank.turret.localRotation=Quaternion.Euler(0,45,0);
                for(int i=0;i<ports.Length;i++){
                    var point=(Vector3)port.Invoke(null,new object[]{tank,i});
                    ports[i]=tank.turret.InverseTransformPoint(point);
                    Check(ports[i].z>.9f && (i%2==0?ports[i].x<-1.4f:ports[i].x>1.4f),"port "+i+" tracks aim");
                    for(int j=0;j<i;j++)Check((ports[i]-ports[j]).sqrMagnitude>.09f,"rocket cell overlap");
                }
                MeshFilter[] parts=obj.GetComponentsInChildren<MeshFilter>();
                bool Has(string name)=>Array.Exists(parts,m=>m.sharedMesh==Part(name));
                Check(Has("CrownGun") && Has("Strut") && Has("Jack"),"complete pilot rig");
                damage.Invoke(null,new object[]{tank,true,true,true});
                Check(Has("WalkerBreach") && Has("CrownGunWreck") && Has("ExposedShin"),"broken sections");
                damage.Invoke(null,new object[]{tank,false,false,false});
                Check(Has("Walker") && Has("CrownGun") && !Has("ExposedShin"),"restored sections");
            }finally{UnityEngine.Object.DestroyImmediate(obj);}
            Debug.Log("TITAN40 meshes | "+near+" pilot triangles | "+far+" distant triangles");
        }
    }
}
