using UnityEngine;
namespace TankiIntegration
{
    public sealed partial class GarageMenu
    {
        void RoundDisplayPlatform()
        {
            // Circular service apron surrounds the existing detailed lift.
            Pipe(new Vector3(0,.12f,0),new Vector3(0,.8f,0),7.9f,DeckSteel("Reflective apron",7,7));
            for(int i=0;i<64;i++)
            {
                float a=i*Mathf.PI*2/64, b=(i+1)*Mathf.PI*2/64;
                Vector3 p=new Vector3(Mathf.Cos(a)*7.7f,.85f,Mathf.Sin(a)*7.7f);
                Vector3 q=new Vector3(Mathf.Cos(b)*7.7f,.85f,Mathf.Sin(b)*7.7f);
                Beam("Circular platform rim",p,q,.18f,metal);
                var inner=p*.79f;inner.y=.81f;var end=q*.79f;end.y=.81f;
                Beam("Recessed rail",inner,end,.07f,dark);
                if(i%2==0)Beam("Apron joint",p-Vector3.up*.05f,inner,.035f,dark);
                if(i%4==0) Box("Platform radial light",p+Vector3.up*.06f,new Vector3(.35f,.07f,.13f),blue,new Vector3(0,-a*Mathf.Rad2Deg,0));
                p=new Vector3(Mathf.Cos(a)*7.5f,10.6f,Mathf.Sin(a)*7.5f);
                q=new Vector3(Mathf.Cos(b)*7.5f,10.6f,Mathf.Sin(b)*7.5f);
                Beam("Overhead service ring",p,q,.28f,dark);
                if(i%4<2) Beam("Overhead strip",p-Vector3.up*.17f,q-Vector3.up*.17f,.08f,white);
            }
        }
    }
}
