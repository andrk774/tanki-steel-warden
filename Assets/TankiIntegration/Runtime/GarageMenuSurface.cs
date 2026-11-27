using UnityEngine;
namespace TankiIntegration
{
 public sealed partial class GarageMenu
 {
  Sprite menuSurface;
  Sprite MenuSurface(){
   if(menuSurface)return menuSurface;
   var texture=new Texture2D(32,32,TextureFormat.RGBA32,false);texture.wrapMode=TextureWrapMode.Clamp;texture.filterMode=FilterMode.Bilinear;
   var pixels=new Color[32*32];for(int y=0;y<32;y++)for(int x=0;x<32;x++){float dx=Mathf.Max(7-x,0,x-24),dy=Mathf.Max(7-y,0,y-24);pixels[y*32+x]=new Color(1,1,1,Mathf.Clamp01(7.5f-Mathf.Sqrt(dx*dx+dy*dy)));}texture.SetPixels(pixels);texture.Apply();
   menuSurface=Sprite.Create(texture,new Rect(0,0,32,32),new Vector2(.5f,.5f),100,0,SpriteMeshType.FullRect,new Vector4(8,8,8,8));owned.Add(texture);owned.Add(menuSurface);return menuSurface;
  }
 }
}
