using UnityEngine;

namespace TankiIntegration
{
    // A separate batching root: only the blades turn, the housing stays fixed.
    public sealed class GarageRotor : MonoBehaviour
    {
        public float degreesPerSecond=32;
        void Update(){transform.Rotate(0,0,degreesPerSecond*Time.unscaledDeltaTime,Space.Self);}
    }
}
