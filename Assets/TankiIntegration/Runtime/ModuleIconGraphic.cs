using UnityEngine;
using UnityEngine.UI;
namespace TankiIntegration
{
    [ExecuteAlways,RequireComponent(typeof(CanvasRenderer))]
    public sealed class ModuleIconGraphic:MaskableGraphic
    {
        public int kind;
        protected override void OnPopulateMesh(VertexHelper vh)
        {
            vh.Clear();
            if(kind==0){for(int i=0;i<6;i++){float a=i*Mathf.PI/3;Line(vh,32+10*Mathf.Cos(a),32+10*Mathf.Sin(a),32+24*Mathf.Cos(a),32+24*Mathf.Sin(a));}Path(vh,22,22,42,22,42,42,22,42,22,22);}
            if(kind==1){Path(vh,6,32,22,44,42,44,58,32,42,20,22,20,6,32);Line(vh,10,10,54,54);}
            if(kind==2||kind==4){Path(vh,12,50,32,57,52,50,48,24,32,8,16,24,12,50);if(kind==4){Line(vh,32,21,32,44);Line(vh,22,33,42,33);}else Path(vh,23,33,30,26,42,42);}
            if(kind==3)Path(vh,25,53,39,53,39,39,53,39,53,25,39,25,39,11,25,11,25,25,11,25,11,39,25,39,25,53);
            if(kind==5)Path(vh,37,57,16,29,31,29,25,7,50,37,35,37,37,57);
        }
        void Path(VertexHelper vh,params float[] p){for(int i=0;i<p.Length-2;i+=2)Line(vh,p[i],p[i+1],p[i+2],p[i+3]);}
        void Line(VertexHelper vh,float ax,float ay,float bx,float by)
        {
            var r=rectTransform.rect;var a=new Vector2(r.x+ax*r.width/64,r.y+ay*r.height/64);var b=new Vector2(r.x+bx*r.width/64,r.y+by*r.height/64);
            var d=(b-a).normalized;var n=new Vector2(-d.y,d.x)*1.5f;int start=vh.currentVertCount;
            vh.AddVert(a-n,color,Vector2.zero);vh.AddVert(a+n,color,Vector2.zero);vh.AddVert(b+n,color,Vector2.zero);vh.AddVert(b-n,color,Vector2.zero);
            vh.AddTriangle(start,start+1,start+2);vh.AddTriangle(start,start+2,start+3);
        }
    }
}
