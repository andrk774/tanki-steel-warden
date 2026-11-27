using UnityEngine;

namespace TankiIntegration
{
    public sealed partial class GarageMenu
    {
        void PlatformDeck(Material rubber,Material chrome,Material enamel)
        {
            var perforated=Mat("Perforated service steel",new Color(.52f,.56f,.59f),.62f,.36f);
            const int n=256;var texture=new Texture2D(n,n,TextureFormat.RGB24,true);
            var pixels=new Color[n*n];var random=new System.Random(351);
            for(int y=0;y<n;y++)for(int x=0;x<n;x++)
            {
                float dx=x%32-16,dy=y%32-16,r=Mathf.Sqrt(dx*dx+dy*dy);
                float v=.68f+(float)random.NextDouble()*.09f;
                if(r<6)v=.065f;
                else if(r<8)v=dy<0?.36f:.94f;
                pixels[y*n+x]=new Color(v,v,v);
            }
            texture.SetPixels(pixels);texture.Apply(true);texture.wrapMode=TextureWrapMode.Repeat;texture.anisoLevel=8;
            owned.Add(texture);perforated.mainTexture=texture;perforated.mainTextureScale=new Vector2(1,1.4f);
            var ribbed=Mat("Rolled ribbed steel",new Color(.42f,.46f,.49f),.64f,.32f);
            var ribs=new Texture2D(n,n,TextureFormat.RGB24,true);
            for(int y=0;y<n;y++)for(int x=0;x<n;x++)
            {
                // Paired diagonal raised treads, with a lit bevel and a darker recess.
                int cellX=x%32,cellY=y%32;
                int diagonal=((x/32+y/32)%2==0?cellX+cellY:cellX-cellY+32)%32;
                float v=.53f+(float)random.NextDouble()*.055f;
                if(cellX>5 && cellX<27 && cellY>5 && cellY<27)
                {
                    if(diagonal<3)v=.86f;
                    else if(diagonal<6)v=.64f;
                    else if(diagonal<8)v=.24f;
                }
                pixels[y*n+x]=new Color(v,v,v);
            }
            ribs.SetPixels(pixels);ribs.Apply(true);ribs.wrapMode=TextureWrapMode.Repeat;ribs.anisoLevel=8;
            owned.Add(ribs);ribbed.mainTexture=ribs;
            var smooth=Mat("Brushed removable plate",new Color(.46f,.48f,.5f),.7f,.4f);
            SurfaceFinish(smooth,729,.62f,.06f);
            foreach(float side in new[]{-1f,1f})
            {
                for(int j=0;j<6;j++)
                {
                    float z=-5.2f+j*2.08f;
                    Material finish=j%3==0?perforated:j%3==1?ribbed:smooth;
                    Box("Modular track plate",new Vector3(side*2.23f,1.1f,z),new Vector3(1.86f,.12f,1.98f),finish);
                    if(j%3==2)
                    {
                        Box("Inset plate handhold",new Vector3(side*2.23f,1.165f,z+.66f),new Vector3(.54f,.01f,.13f),rubber);
                        Box("Recessed handhold lip",new Vector3(side*2.23f,1.173f,z+.7f),new Vector3(.44f,.014f,.035f),chrome);
                        for(int slot=0;slot<4;slot++)
                            Box("Drainage slot",new Vector3(side*2.23f-.45f+slot*.3f,1.165f,z-.62f),new Vector3(.09f,.01f,.3f),rubber);
                    }
                    foreach(float edge in new[]{-1f,1f})
                    {
                        Box("Plate edge rib",new Vector3(side*2.23f+edge*.91f,1.17f,z),new Vector3(.035f,.025f,1.96f),chrome);
                        foreach(float end in new[]{-.85f,.85f})
                            Pipe(new Vector3(side*2.23f+edge*.77f,1.16f,z+end),new Vector3(side*2.23f+edge*.77f,1.185f,z+end),.04f,chrome);
                    }
                    // Short painted alignment marks stay on the outer strip, clear of the tracks.
                    Box("Panel alignment mark",new Vector3(side*3.31f,1.067f,z+.7f),new Vector3(.12f,.02f,.32f),yellow);
                }
                Box("Side platform fascia",new Vector3(side*4.02f,.57f,0),new Vector3(.1f,.73f,13),metal);
                Box("Side inset hazard band",new Vector3(side*4.08f,.77f,0),new Vector3(.045f,.32f,12.8f),rubber);
                for(int i=-17;i<=17;i++)Box("Diagonal fascia warning",new Vector3(side*4.11f,.77f,i*.36f),new Vector3(.025f,.28f,.16f),yellow,new Vector3(-32,0,0));
                foreach(float z in new[]{-4.7f,0f,4.7f})
                {
                    Box("Fascia service hatch",new Vector3(side*4.09f,.38f,z),new Vector3(.06f,.26f,1.4f),dark);
                    Box("Fascia marker lamp",new Vector3(side*4.14f,.39f,z),new Vector3(.04f,.05f,.5f),white);
                }
                Box("End platform fascia",new Vector3(0,.57f,side*6.56f),new Vector3(8,.75f,.16f),metal);
                Box("End hazard band",new Vector3(0,.78f,side*6.66f),new Vector3(7.8f,.3f,.04f),rubber);
                for(int i=-10;i<=10;i++)Box("End diagonal warning",new Vector3(i*.36f,.78f,side*6.69f),new Vector3(.17f,.27f,.025f),yellow,new Vector3(0,0,-32));
                Box("End grip plate",new Vector3(0,1.09f,side*6.15f),new Vector3(7.2f,.11f,.45f),perforated);
                // Individual light fixtures stay flush with the surrounding walkway.
                foreach(float z in new[]{-6f,-2f,2f,6f})
                {
                    Box("Catwalk lamp socket",new Vector3(side*5.7f,.04f,z),new Vector3(.6f,.08f,.3f),rubber);
                    Box("Catwalk work lamp",new Vector3(side*5.7f,.09f,z),new Vector3(.42f,.035f,.17f),white);
                }
                Beam("Under deck truss",new Vector3(side*3.2f,-.2f,-5.8f),new Vector3(-side*3.2f,-.2f,5.8f),.22f,enamel);
            }
        }

        void WorkshopEquipment(Material enamel,Material chrome,Material rubber,Material screen)
        {
            // Tool trolley on the near side of the pit.
            Vector3 p=new Vector3(-8.1f,0,4.8f);
            Box("Tool trolley body",p+Vector3.up*.85f,new Vector3(2.5f,1.25f,1.05f),enamel);
            Box("Trolley worktop",p+Vector3.up*1.51f,new Vector3(2.65f,.1f,1.2f),chrome);
            for(int i=0;i<4;i++)
            {
                Box("Tool drawer",p+new Vector3(0,.42f+i*.27f,.55f),new Vector3(2.27f,.21f,.07f),metal);
                Box("Drawer handle",p+new Vector3(0,.44f+i*.27f,.61f),new Vector3(.9f,.045f,.055f),chrome);
            }
            foreach(float x in new[]{-1f,1f})foreach(float z in new[]{-.4f,.4f})
                Pipe(p+new Vector3(x-.06f,.2f,z),p+new Vector3(x+.06f,.2f,z),.18f,rubber);
            Beam("Trolley pull handle",p+new Vector3(1.4f,1.3f,-.4f),p+new Vector3(1.4f,1.3f,.4f),.08f,chrome);
            for(int i=0;i<4;i++)Box("Tool on worktop",p+new Vector3(-.7f+i*.42f,1.59f,0),new Vector3(.1f,.065f,.58f),chrome,new Vector3(0,i*12,0));
            // Charging rack and cable drums keep the lower service area readable.
            Vector3 rack=new Vector3(8,0,5);
            Box("Charging cabinet",rack+Vector3.up*1.25f,new Vector3(2,2.5f,.95f),dark);
            for(int i=0;i<3;i++)
            {
                Box("Battery cassette",rack+new Vector3(0,.45f+i*.75f,.5f),new Vector3(1.7f,.6f,.2f),metal);
                Box("Battery status light",rack+new Vector3(.6f,.45f+i*.75f,.62f),new Vector3(.22f,.05f,.025f),screen);
                Box("Battery handle",rack+new Vector3(-.2f,.45f+i*.75f,.66f),new Vector3(.65f,.07f,.1f),chrome);
            }
            foreach(float z in new[]{-5f,5f})
            {
                Pipe(new Vector3(-6.1f,-1.4f,z),new Vector3(-5.4f,-1.4f,z),.42f,rubber);
                foreach(float x in new[]{-6.15f,-5.35f})Pipe(new Vector3(x,-1.4f,z),new Vector3(x+.05f,-1.4f,z),.53f,enamel);
            }
            Box("Overhead crane beam",new Vector3(0,10.2f,-8.7f),new Vector3(21,.55f,.5f),enamel);
            Box("Crane upper flange",new Vector3(0,10.53f,-8.7f),new Vector3(21,.12f,.85f),metal);
            Box("Crane lower flange",new Vector3(0,9.87f,-8.7f),new Vector3(21,.12f,.85f),metal);
            Box("Hoist housing",new Vector3(-7,9.5f,-8.7f),new Vector3(1.15f,.65f,1),dark);
            Beam("Hoist cable",new Vector3(-7,9.2f,-8.7f),new Vector3(-7,6.6f,-8.7f),.035f,rubber);
            Pipe(new Vector3(-7,6.6f,-8.7f),new Vector3(-7,6.3f,-8.7f),.1f,chrome);
            Beam("Hoist hook",new Vector3(-7,6.3f,-8.7f),new Vector3(-6.7f,6.4f,-8.7f),.1f,chrome);
        }
    }
}
