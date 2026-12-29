using UnityEngine;
namespace TankiIntegration
{
    // Match data are independent of the camera, input device and rendering frequency.
    public sealed class TitanMatch
    {
        public const int Size=12, Limit=180;
        public const float TimeLimit=240, Radius=6.6f, Respawn=5;
        public sealed class Point
        {
            public float progress;
            public int owner=-1;
            public bool contested;
            public int allies,opponents;
            public int Advance(int blue,int red,float dt)
            {
                allies=blue;opponents=red;contested=blue>0 && red>0;
                if(contested || blue+red==0)return -1;
                int sign=blue>0?1:-1;
                progress=Mathf.MoveTowards(progress,sign,dt*(.25f+.075f*Mathf.Min(2,blue+red-1)));
                if(owner==0 && progress<=0 || owner==1 && progress>=0)owner=-1;
                if(owner<0 && Mathf.Abs(progress)>=1) return owner=sign>0?0:1;
                return -1;
            }
        }
        public sealed class Suit
        {
            public const int Hull=600, Plate=165, Pod=95, Legs=115;
            public int hp,armour,pod,legs,generation;
            public float protect,wait;
            public bool Down=>hp<=0;
            public float Speed=>legs>0?8.3f:4.6f;
            public void Reset()
            {
                hp=Hull;armour=Plate;pod=Pod;legs=Legs;generation++;
                protect=2;wait=0;
            }
            public void Repair()
            {
                if(Down)return;
                armour=Plate;legs=Legs;pod=Pod;hp=Mathf.Min(Hull,hp+110);
            }
            // Front armour absorbs direct rounds. Elevated hits disable the rack,
            // low hits the drive. Unarmoured rear and side hits pass through.
            public int Hit(int damage,bool front,float height)
            {
                if(Down || protect>0 || damage<=0)return 0;
                int before=hp+armour;
                if(front && armour>0){
                    int soaked=Mathf.Min(armour,damage);
                    damage-=soaked;armour-=soaked;
                }
                if(height>=1.95f)pod=Mathf.Max(0,pod-damage);
                else if(height<1.05f)legs=Mathf.Max(0,legs-damage);
                hp=Mathf.Max(0,hp-damage);
                if(Down)wait=Respawn;
                return before-hp-armour;
            }
        }
        public readonly Point[] points={new Point(),new Point(),new Point()};
        public readonly int[] score=new int[2];
        public float remaining=TimeLimit;
        public bool Finished=>remaining<=0 || score[0]>=Limit || score[1]>=Limit;
        public int Result=>score[0]==score[1]?-1:score[0]>score[1]?0:1;
        // Re-evaluate assignments against the other live pilots. The last
        // defender of an owned beacon stays until another defender can take it.
        public enum Duty { Guard, Intercept, Flank }
        public int Assign(int team,int current,int[] others,float[] metres,out Duty duty)
        {
            int chosen=current;float best=float.NegativeInfinity;
            for(int i=0;i<points.Length;i++){
                var p=points[i];
                if(float.IsInfinity(metres[i]))continue;
                float score=(p.owner==team?0:36)+(p.contested?62:0);
                if(others[i]==0)score+=p.owner==team?135:85;
                score-=others[i]*25+metres[i]*.32f;
                if(current==i)score+=14;
                if(score>best){chosen=i;best=score;}
            }
            var point=points[chosen];
            duty=point.contested?Duty.Intercept:point.owner==team?Duty.Guard:Duty.Flank;
            return chosen;
        }
        float tick;
        public void Step(float dt)
        {
            if(Finished)return;
            remaining=Mathf.Max(0,remaining-dt);
            tick+=dt;
            while(tick>=1){
                tick--;
                foreach(Point p in points)if(p.owner>=0 && !p.contested)score[p.owner]++;
            }
        }
    }

    // Three fixed cost fields shared by all pilots, including fallback steering
    // around obstructed corners. No per-frame path requests.
    public sealed class TitanRoutes
    {
        const int W=60,H=48, N=W*H;
        readonly int[,] next=new int[3,N];
        readonly int[,] hops=new int[3,N];
        readonly int[] steps={-W,W,-1,1};
        readonly int map;
        public TitanRoutes(int variant,Vector3[] goals)
        {
            map=variant;
            var open=new bool[N];
            var queue=new int[N];
            for(int i=0;i<N;i++)open[i]=TitanCity.Free(map,Pos(i),1.68f);
            for(int n=0;n<3;n++){
                for(int j=0;j<N;j++)next[n,j]=-1;
                int seed=Cell(goals[n]);
                int first=0,end=1;queue[0]=seed;next[n,seed]=seed;
                while(first<end){
                    int i=queue[first++];
                    foreach(int d in steps){
                        int k=i+d;
                        if(k<0 || k>=N || Mathf.Abs(i%W-k%W)>1 || !open[k] || next[n,k]>=0)continue;
                        hops[n,k]=hops[n,i]+1;next[n,k]=i;queue[end++]=k;
                    }
                }
            }
        }
        static Vector3 Pos(int i)=>new Vector3((i%W)*2-59,0,(i/W)*2-47);
        static int Cell(Vector3 p)=>Mathf.Clamp(Mathf.FloorToInt((p.z+48)*.5f),0,H-1)*W+Mathf.Clamp(Mathf.FloorToInt((p.x+60)*.5f),0,W-1);
        public float Metres(Vector3 p,int goal,Vector3 end){
            int cell=Cell(p);
            if(next[goal,cell]<0)return float.PositiveInfinity;
            if(cell==Cell(end))return Vector3.Distance(p,end);
            return Vector3.Distance(p,Pos(cell))+2*hops[goal,cell]+Vector3.Distance(Pos(Cell(end)),end);
        }
        public static float Cost(float path,float speed,bool switching,float sinceChange){
            return path*8.3f/Mathf.Max(1,speed)+(switching?Mathf.Clamp01(1-sinceChange/3)*30:0);
        }
        public bool Connected(Vector3 p,int goal)=>next[goal,Cell(p)]>=0;
        public Vector3 Steer(Vector3 p,int goal,Vector3 target)
        {
            int cell=Cell(p);
            if(next[goal,cell]<0){
                int best=-1;float distance=999;
                for(int j=-2;j<=2;j++)for(int k=-2;k<=2;k++){
                    int i=cell+j*W+k;
                    if(i<0 || i>=N || next[goal,i]<0)continue;
                    float d=(Pos(i)-p).sqrMagnitude;
                    if(d<distance){distance=d;best=i;}
                }
                return best<0?target:Pos(best);
            }
            Vector3 dest=Pos(cell);
            for(int j=0;j<4;j++){
                int step=next[goal,cell];
                Vector3 candidate=step==cell?target:Pos(step);
                if(!TitanCity.Free(map,Vector3.Lerp(p,candidate,.5f),1.56f) ||
                   !TitanCity.Free(map,Vector3.Lerp(p,candidate,.75f),1.56f))break;
                dest=candidate;
                if(step==cell)break;
                cell=step;
            }
            return dest;
        }
    }
}
