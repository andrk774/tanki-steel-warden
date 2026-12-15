using UnityEngine;
namespace TankiIntegration
{
    public sealed class SurveyOptic : MonoBehaviour
    {
        void Update()
        {
            transform.localRotation=Quaternion.Euler(0,62*Mathf.Sin(Time.time*1.18f),0);
        }
    }
}
