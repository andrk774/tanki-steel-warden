using UnityEngine;
using static UnityEngine.Mathf;
namespace TankiIntegration
{
    public sealed partial class TitanOps
    {
        struct Flight
        {
            public bool active;
            public int owner,enemy,life;
            public float age;
            public Vector3 p,v;
        }
        readonly Flight[] missiles=new Flight[96];
        int strikes,shots,launches,breaches,destroyed;
        void Cannon(Pilot b,Pilot aim,bool human)
        {
            shots++;
            b.gun=human?.245f:.48f+.07f*(b.id%3);
            b.suit.protect=0;
            Vector3 origin=b.tank.Muzzle;
            if(human){Sound(0);shake=.051f;}
            if(Blocked(b.Body,origin)){Burst(origin,.38f);return;}
            Vector3 ray=b.tank.turret.forward;
            if(aim!=null && Vector3.Dot(ray,(aim.p-b.p).normalized)>.966f){
                var h=human?(tilt<10?2.35f:tilt>18?.73f:1.48f):shots%5==0?.76f:1.4f;
                ray=(aim.p+Vector3.up*h-origin).normalized;
            }else if(human)ray=Quaternion.Euler(tilt-13,heading,0)*Vector3.forward;
            // A shot cannot pass through a wall. Hit boxes use the same sweep for
            // bullets and missiles, so fast rounds never skip over a thin target.
            float range=106;
            if(Physics.Raycast(origin,ray,out var wall,range,Wall,QueryTriggerInteraction.Ignore))range=wall.distance;
            Pilot hit=Sweep(b,origin,ray,ref range);
            Vector3 end=origin+ray*range;
            Trail(origin,end,.08f,b.Team==0?Ice:Flame,.085f);
            Puff(origin,.37f,Flame,.12f,ray);
            if(hit!=null){
                Vector3 centre=hit.p-origin;float height=origin.y+ray.y*Max(0,Vector3.Dot(centre,ray));
                if(aim==hit && human)height=tilt<10?2.35f:tilt>18?.73f:1.48f;
                Hurt(hit,b,human?57:34,height,end);
            }else if(range<106)Burst(end,.36f);
        }
        Pilot Sweep(Pilot from,Vector3 p,Vector3 axis,ref float length)
        {
            Pilot first=null;
            int i=from.Team==0?6:0;
            for(int stop=i+6;i<stop;i++){
                Pilot e=crew[i];if(e.suit.Down)continue;
                Vector3 d=e.Body-p;
                float projection=Vector3.Dot(d,axis);
                float q=2.36f-(d.sqrMagnitude-projection*projection);
                if(q<0)continue;
                float half=Sqrt(q);
                if(projection+half<0)continue;
                float front=Max(0,projection-half);
                if(front>=length)continue;
                length=front;first=e;
            }
            return first;
        }
        int blockedPorts,lastTarget=-1;
        float nextCheck;
        public static Vector3 LaunchVelocity(Vector3 offset,Vector3 right,int index)
            =>offset.normalized*16+Vector3.up*(14+index)+right*((index%2==0?-1:1)*(3+index));
        const float GuidanceDelay=.13f;
        static Vector3 Guide(Vector3 p,Vector3 v,Vector3 aim,Vector3 targetSpeed,float dt)
        {
            Vector3 dest=aim+Vector3.up*2.21f+targetSpeed*Min(.2f,Vector3.Distance(aim,p)*.019f);
            return Vector3.RotateTowards(v,(dest-p).normalized*43,dt*5.1f,dt*56);
        }
        // A 0.6 s projection, using the current target velocity. It never authorises or cancels fire.
        public static bool LaunchBlocked(Vector3 body,Vector3 port,Vector3 velocity,Vector3 aim,Vector3 targetSpeed)
        {
            if(Blocked(body,port))return true;
            float age=0;
            for(int i=0;i<18;i++){
                age+=StepTime;
                if(age>GuidanceDelay)velocity=Guide(port,velocity,aim,targetSpeed,StepTime);
                Vector3 next=port+velocity*StepTime;
                if(Blocked(port,next))return true;
                if((next-aim-Vector3.up*1.65f).sqrMagnitude<2.36f)break;
                aim+=targetSpeed*StepTime;
                port=next;
            }
            return false;
        }
        void CheckPorts()
        {
            if(Me.suit.Down||Me.suit.pod<=0||Me.target<0||Me.rack>0||Me.lockTime<1||crew[Me.target].suit.Down){
                blockedPorts=0;lastTarget=-1;return;
            }
            if(lastTarget==Me.target && clock<nextCheck)return;
            lastTarget=Me.target;nextCheck=clock+.1f;blockedPorts=0;
            var target=crew[Me.target];
            for(int i=0;i<6;i++){
                var velocity=LaunchVelocity(target.p-Me.p,Me.tank.turret.right,i);
                if(LaunchBlocked(Me.Body,TitanRig.RocketPort(Me.tank,i),velocity,target.p,target.v))blockedPorts++;
            }
        }
        void Rocket(Pilot b,Pilot aim,int index)
        {
            if(index==0)launches++;
            b.suit.protect=0;
            b.salvoGeneration=aim.suit.generation;
            Vector3 port=TitanRig.RocketPort(b.tank,index);
            if(Blocked(b.Body,port)){Burst(port,.46f);return;}
            for(int i=0;i<missiles.Length;i++){
                if(missiles[i].active)continue;
                missiles[i]=new Flight {active=true,owner=b.id,enemy=aim.id,life=aim.suit.generation,
                    p=port,v=LaunchVelocity(aim.p-b.p,b.tank.turret.right,index)};
                return;
            }
        }
        void Fly(float dt)
        {
            for(int i=0;i<missiles.Length;i++){
                ref Flight f=ref missiles[i];
                if(!f.active)continue;
                rocketFrame=true;f.age+=dt;
                Pilot aim=crew[f.enemy],launcher=crew[f.owner];
                if(f.age>GuidanceDelay && !aim.suit.Down && aim.suit.generation==f.life){
                    f.v=Guide(f.p,f.v,aim.p,aim.v,dt);
                }
                Vector3 dir=f.v.normalized;
                float length=f.v.magnitude*dt;
                bool wall=Physics.Raycast(f.p,dir,out var obstacle,length,Wall,QueryTriggerInteraction.Ignore);
                if(wall)length=obstacle.distance;
                Pilot hit=Sweep(launcher,f.p,dir,ref length);
                Vector3 end=f.p+dir*length;
                Trail(f.p,end,.12f,Flame,.095f);
                Smoke(f.p);
                if(hit!=null || wall || f.age>=3.65f){
                    f.active=false;
                    if(hit!=null)Hurt(hit,launcher,launcher==Me?52:32,2.18f,end);
                    else Burst(end,.75f);
                }
                f.p=end;
            }
        }
        void Hurt(Pilot target,Pilot source,int amount,float y,Vector3 at)
        {
            var s=target.suit;
            bool plate=s.armour>0,pod=s.pod>0,legs=s.legs>0;
            bool frontal=Vector3.Dot(target.tr.forward,(source.p-target.p).normalized)>.42f;
            if(s.Hit(amount,frontal,y)==0)return;
            strikes++;
            if(target==Me)hitPulse=.35f;
            if(source==Me)hitMark=.19f;
            bool snap=plate && s.armour==0 || pod && s.pod==0 || legs && s.legs==0;
            if(snap){
                breaches++;
                if(target==Me || source==Me)Notice((target==Me?"УРОН   /   ":"КРИТ   /   ")+
                    (pod&&s.pod==0?"ПУСКОВАЯ":legs&&s.legs==0?"ПРИВОД":"БРОНЯ"));
            }
            Sync(target);
            Burst(at,s.Down?2.5f:snap?1.2f:.51f);
            if(s.Down){
                source.kills++;destroyed++;
                match.score[source.Team]+=2;
                target.volley=0;target.target=-1;
                if(source==Me || target==Me){
                    Notice(names[source.id]+"    /    "+names[target.id]+"   +2");Sound(2);
                }
            }
        }
    }
}
