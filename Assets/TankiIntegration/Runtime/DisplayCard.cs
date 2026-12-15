using UnityEngine;
using UnityEngine.EventSystems;
namespace TankiIntegration
{
    public sealed class DisplayCard:MonoBehaviour, IPointerEnterHandler, IPointerExitHandler
    {
        internal RectTransform image;
        bool active;
        float lift;
        public void OnPointerEnter(PointerEventData e){active=true;}
        public void OnPointerExit(PointerEventData e){active=false;}
        void Update()
        {
            float goal=active?1:0;
            if(!image||goal==lift)return;
            lift=Mathf.MoveTowards(lift,goal,Time.unscaledDeltaTime*6);
            image.localRotation=Quaternion.Euler(-5*lift,12*lift,0);
            image.localScale=Vector3.one*(1+.085f*lift);
        }
    }
}
