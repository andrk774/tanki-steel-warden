using UnityEngine;
namespace TankiIntegration
{
    public sealed class BattleProjectiles : MonoBehaviour
    {
        sealed class Bolt {public Transform visual;public BattleTank owner;public Vector3 direction;public float damage,remaining;}
        readonly Bolt[] bolts=new Bolt[64];int cursor;Material material;SandboxBattle battle;
        void Awake()
        {
            battle=GetComponent<SandboxBattle>();material=new Material(Shader.Find("Sprites/Default"));material.color=new Color(.1f,1,1);
            for(int i=0;i<bolts.Length;i++)
            {
                var go=GameObject.CreatePrimitive(PrimitiveType.Sphere);go.name="Twins plasma";go.transform.SetParent(transform);go.transform.localScale=Vector3.one*.35f;
                Destroy(go.GetComponent<Collider>());go.GetComponent<Renderer>().sharedMaterial=material;go.SetActive(false);bolts[i]=new Bolt{visual=go.transform};
            }
        }
        public void Launch(BattleTank owner,Vector3 origin,Vector3 direction,float damage)
        {
            var b=bolts[cursor++%bolts.Length];b.owner=owner;b.direction=direction.normalized;b.damage=damage;b.remaining=owner.Range;b.visual.position=origin;b.visual.gameObject.SetActive(true);
        }
        void Update()
        {
            if(battle.EffectsPaused)return;
            foreach(var b in bolts)
            {
                if(!b.visual.gameObject.activeSelf)continue;
                if(!battle.Running || !b.owner){b.visual.gameObject.SetActive(false);continue;}
                float travel=Mathf.Min(b.remaining,BattleRules.ProjectileSpeed*Time.deltaTime);
                if(BattleTrace.Cast(b.visual.position,b.direction,travel,BattleRules.ProjectileRadius,b.owner,out var hit))
                {
                    battle.ProjectileHit(b.owner,hit,b.direction,b.damage);b.visual.gameObject.SetActive(false);continue;
                }
                b.visual.position+=b.direction*travel;b.remaining-=travel;
                if(b.remaining<=0)b.visual.gameObject.SetActive(false);
            }
        }
        void OnDestroy(){if(material)Destroy(material);}
    }
}
