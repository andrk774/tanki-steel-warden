using UnityEngine;
using System.Collections.Generic;
namespace TankiIntegration {
 public sealed partial class SandboxBattle {
    readonly List<Forge27> scenery27=new List<Forge27>(48);
    readonly Forge27[] standing27=new Forge27[2], ruins27=new Forge27[2];
    readonly float[] collapse27=new float[2];
    float nextDetail27;
    Forge27 Place27(int id,Vector3 p,Vector3 size,float angle=0,Transform parent=null,int piece=0){
        var item=Forge27.Attach(parent?parent:transform,id,p,size,angle,piece);
        scenery27.Add(item);
        item.Detail(ViewDistanceSquared(item.transform.position)>1600);
        return item;
    }
    static readonly int[,] district27={
       {22,23,28,56,55,47},{20,21,30,57,55,46},{26,22,27,55,58,48},
       {24,23,29,54,58,50},{25,21,27,53,56,49},{19,20,30,53,57,45},{23,26,29,55,56,51}
    };
    void District27(int n,Vector3 origin){
        for(int side=0;side<2;side++){
            int s=2*side-1;
            int block=district27[n,side];
            var at=origin+new Vector3(s*36,-.35f,-54);
            var scale=new Vector3(18,block==25?31:block==19?17:12,11);
            standing27[side]=Place27(block,at,scale);
            ruins27[side]=Place27(block+12,at,Vector3.Scale(scale,new Vector3(1,.71f,1)));
            ruins27[side].gameObject.SetActive(false);
            Place27(district27[n,2],origin+new Vector3(68*s,-1,23),new Vector3(15,14,9),-90*s);
            Place27(district27[n,5],origin+new Vector3(53*s,-2,58),new Vector3(12,20,12),35*s);
            for(int j=0;j<5;j++){
                int id=district27[n,3+j%2];
                float h=id==56?2:id==57?3:8+j;
                Place27(id,origin+new Vector3(s*(66+j%2*2),-.4f,-36+9*j),new Vector3(h*.62f,h,h*.62f),j*67);
            }
        }
        if(n==1||n==5){
            Place27(46,origin+new Vector3(-8,-2,-57),new Vector3(6,38,6));
            Place27(49,origin+new Vector3(16,-1,-55),new Vector3(9,8,9));
            Place27(50,origin+new Vector3(70,-1,0),new Vector3(7,9,20));
            Place27(51,origin+new Vector3(-69,-1,3),new Vector3(6,6,16));
        }
        if(n==5){
            var pivot=new GameObject("Wheel axle").transform;pivot.SetParent(transform,false);
            pivot.localPosition=origin+new Vector3(0,17,57);
            Place27(52,new Vector3(0,-14,0),new Vector3(4,28,28),90,pivot);
            Place27(52,origin+new Vector3(0,-1,57),new Vector3(6,5,11),90,null,1);
            wheel26=pivot;
        }
    }
    void Tick27(){
        if(Time.time>=nextDetail27){
            nextDetail27=Time.time+.32f;
            float range=PilotControls.Busy?13:PilotControls.Target<=45?22:56;
            foreach(var item in scenery27)if(item&&item.gameObject.activeInHierarchy)
                {
                    float d=ViewDistanceSquared(item.transform.position);
                    item.Range29(d,range);
                }
        }
        for(int side=0;side<2;side++){
            bool lost=(cup.broken&(2<<side))!=0;
            if(!lost&&collapse27[side]<=0)continue;
            float f=lost?Mathf.Min(1,collapse27[side]+Time.deltaTime*1.35f):0;
            if(f==collapse27[side])continue;
            collapse27[side]=f;
            var t=standing27[side].transform;
            t.gameObject.SetActive(f<1);ruins27[side].gameObject.SetActive(f>.33f);
            t.localPosition=ruins27[side].transform.localPosition-Vector3.up*(t.localScale.y*f*f);
            t.localRotation=Quaternion.Euler(0,0,f*f*(side==0?7:-7));
        }
    }
 }
}
