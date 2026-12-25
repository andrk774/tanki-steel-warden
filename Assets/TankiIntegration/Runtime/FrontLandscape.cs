using UnityEngine;
using UnityEngine.AI;

namespace TankiIntegration
{
    public sealed partial class SandboxBattle
    {
        Material weatherSky;
        void FrontLandscape(bool mill,bool pit)
        {
            // Camera-only sky keeps reflections independent of the moving cloud deck.
            weatherSky=new Material(Resources.Load<Shader>("FrontSky"));
            atmosphereAssets.Add(weatherSky);
            weatherSky.SetColor("_Horizon",RenderSettings.fogColor);
            cameraRig.gameObject.AddComponent<Skybox>().material=weatherSky;
            cameraRig.clearFlags=CameraClearFlags.Skybox;
            if(frontier>=0)return;
            var nav=NavMesh.CalculateTriangulation().vertices;
            if(nav.Length==0)return;
            var bounds=new Bounds(nav[0],Vector3.zero);
            foreach(var v in nav)bounds.Encapsulate(v);
            var art=new FieldArt.Parts();
            // Use the actual border of the map when placing decorative grass.
            foreach(var part in FindObjectsOfType<Collider>()){
                if(part.gameObject.layer!=WorldLayer||part.isTrigger)continue;
                bool stoneFace=part.name=="Rock outcrop";
                if(!stoneFace&&!part.name.StartsWith("Barrier_")&&!part.name.StartsWith("Gantry support"))continue;
                var b=part.bounds;
                for(int i=0;i<8;i++){
                    var angle=i*2.4f;
                    Vector3 p=b.center+new Vector3(Mathf.Cos(angle)*(b.extents.x+.32f),0,Mathf.Sin(angle)*(b.extents.z+.32f));
                    if(!Physics.Raycast(p+Vector3.up*4,Vector3.down,out var ground,18,1<<WorldLayer)||ground.normal.y<.83f)continue;
                    p=ground.point;
                    var grass=pit?new Color(.47f,.28f,.065f,0):new Color(.075f,.22f,.058f,0);
                    for(int j=-2;j<=2;j++){
                        var dir=Quaternion.Euler(0,angle*90+j*32,0)*Vector3.right;
                        var tip=p+Vector3.up*(.21f+.14f*Mathf.Cos(j*2+angle))+dir*.21f;
                        var width=Vector3.Cross(dir,Vector3.up)*.055f;
                        art.Face(p-width,p+width,tip,tip,grass);
                        art.Face(p+width,p-width,tip,tip,grass*.73f);
                    }
                }
            }
            var stone=pit?new Color(.38f,.21f,.098f,0):new Color(.09f,.17f,.19f,0);
            var random=new System.Random(pit?811:mill?367:243);
            float Range(float min,float max)=>Mathf.Lerp(min,max,(float)random.NextDouble());
            // Layered silhouettes outside the driveable surface.
            for(int edge=0;edge<4;edge++)
            {
                var q=Quaternion.Euler(0,90*edge,0);
                float width=edge%2==0?bounds.extents.x:bounds.extents.z;
                float depth=edge%2==0?bounds.extents.z:bounds.extents.x;
                for(float x=-width-20;x<width+20;x+=15){
                    Vector3 p=bounds.center+q*new Vector3(x,0,depth+Range(26,49));
                    p.y=-6;
                    float h=Range(14,42);
                    if(mill){
                        art.Box(p+Vector3.up*h*.4f,new Vector3(14,h*.8f,13),stone);
                        for(int j=0;j<3;j++)
                            art.Box(p+Vector3.up*(h*.8f-2-j*1.45f),new Vector3(14.2f,.48f,13.2f),j==1?FieldArt.Amber:FieldArt.Ink);
                        art.Lathe(p,h*.072f,h*.044f,h*1.4f,8,FieldArt.Ink,stone);
                        art.Lathe(p+Vector3.up*h*1.36f,h*.05f,h*.05f,.62f,8,FieldArt.Amber,FieldArt.Amber);
                    }else{
                        float radius=Range(13,23);
                        for(int k=0;k<3;k++){
                            float t=k*.22f;
                            var tint=stone*(.75f+.17f*k);
                            art.Lathe(p+Vector3.up*k*h*.31f,radius*(1-t),radius*(.81f-t),h*.33f,7,tint,tint*.85f);
                        }
                    }
                }
                for(float x=-width;x<width;x+=Range(2.3f,6.5f)){
                    Vector3 p=bounds.center+q*new Vector3(x,0,depth+Range(5,17));
                    p.y=-1;
                    float h=Range(6,17);
                    if(pit){
                        art.Lathe(p,h*.52f,h*.26f,h*.65f,6,stone*.62f,stone);
                        continue;
                    }
                    if(mill&&random.Next(3)!=0)continue;
                    var leaf=new Color(.028f,Range(.095f,.23f),.074f,0);
                    art.Lathe(p,.24f,.14f,h*.64f,5,FieldArt.Ink,stone);
                    for(int k=0;k<4;k++)
                        art.Lathe(p+Vector3.up*(.24f+.15f*k)*h,h*(.23f-.034f*k),0,h*.37f,7,leaf*(.75f+k*.12f),leaf*.88f);
                }
            }
            art.Build(transform,"Skyline and shelter belts");
            DressStructures(mill,pit);
        }
        void DressStructures(bool mill,bool pit)
        {
            var panels=new FieldArt.Parts();
            foreach(var c in FindObjectsOfType<Collider>())
            {
                if(c.gameObject.layer!=WorldLayer||c.isTrigger)continue;
                bool house=c.name.StartsWith("Vilhou_");
                bool silo=c.name=="Industrial silo";
                bool cargo=c.name=="Cargo container";
                bool cut=c.name=="Terrace" || c.name=="Central platform";
                if(silo){
                    for(int i=0;i<3;i++){
                        var at=c.bounds.center+Vector3.up*(i*4-4);
                        panels.Lathe(at,5.09f,5.09f,.22f,24,FieldArt.Steel,FieldArt.Steel);
                    }
                    continue;
                }
                if(!house&&!cargo&&!cut)continue;
                var bounds=c.bounds;
                float reach=bounds.extents.magnitude+2;
                for(int k=0;k<4;k++){
                    Vector3 n=c.transform.rotation*Quaternion.Euler(0,k*90,0)*Vector3.forward;
                    if(Mathf.Abs(n.y)>.1f)continue;
                    Vector3 x=Vector3.Cross(Vector3.up,n).normalized;
                    float yaw=Mathf.Atan2(n.x,n.z)*Mathf.Rad2Deg;
                    // Align cladding with collider faces; reject openings and sloped roofs.
                    for(int j=-4;j<=4;j++){
                        var ray=new Ray(bounds.center+x*(j*2.6f)+n*reach,-n);
                        if(!c.Raycast(ray,out var hit,reach+1)||Vector3.Dot(hit.normal,n)<.98f)continue;
                        bool Fits(float shift)=>c.Raycast(new Ray(ray.origin+x*shift,-n),out var test,reach+1)
                            && Mathf.Abs(test.distance-hit.distance)<.08f;
                        if(!Fits(-1.15f)||!Fits(1.15f))continue;
                        void Trim(float a,float b,float w,float h,Color tint,float d=.05f)
                            =>panels.Box(hit.point+x*a+Vector3.up*b+n*d,new Vector3(w,h,.055f),tint,yaw);
                        if(house){
                            Trim(0,0,1.62f,1.58f,FieldArt.Ink);
                            Trim(0,.02f,1.43f,1.34f,new Color(.085f,.19f,.24f,0),.09f);
                            Trim(0,0,.08f,1.5f,FieldArt.Steel,.13f);
                            Trim(0,.17f,1.54f,.085f,FieldArt.Steel,.13f);
                            Trim(0,-.81f,1.86f,.16f,FieldArt.Steel,.16f);
                            Trim(0,.87f,1.94f,.15f,new Color(.45f,.14f,.054f,0),.17f);
                        }else{
                            float height=Mathf.Min(bounds.size.y-.23f,4.6f);
                            Trim(-1.06f,0,.13f,height,FieldArt.Ink,.11f);
                            Trim(-1.06f,height*.31f,.17f,.42f,FieldArt.Amber,.15f);
                            Trim(0,-height*.4f,2.56f,.12f,pit?new Color(.56f,.32f,.12f,0):FieldArt.Steel);
                            if(cargo)for(int r=0;r<6;r++)Trim(-.74f+r*.32f,0,.075f,3.34f,FieldArt.Steel,.085f);
                        }
                    }
                }
            }
            panels.Build(transform,"Window casements and retaining ribs");
        }
    }
}
