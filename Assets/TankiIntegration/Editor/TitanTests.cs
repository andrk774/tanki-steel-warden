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
            Scoring();
            Damage();
            for(int map=0;map<2;map++)Navigation(map);
            Geometry();
            Debug.Log("TITAN40 PASS | "+assertions+" assertions | "+routes+
                " spawn-beacon routes | capture, scoring, damage, respawn, maps, rig, LOD");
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
