using UnityEngine;
using TankiIntegration;

// TankiXDD controller with Tanki X value smoothing. Serialized prefab fields are retained.
public class PlayerMove : Move
{
    public WheelCollider[] wheels;
    [SerializeField] Transform tracksCenterForForceApply;
    public float multiplierForShader;
    MeshRenderer hullRenderer;
    MaterialPropertyBlock properties;
    readonly SimpleValueSmoother throttle = new SimpleValueSmoother(5f, 8f, 0f, 0f);
    readonly SimpleValueSmoother steering = new SimpleValueSmoother(7f, 7f, 0f, 0f);
    float driveInput, turnInput;

    void Start()
    {
        rb = GetComponent<Rigidbody>();
        rb.interpolation = RigidbodyInterpolation.Interpolate;
        engineAudio = GetComponent<AudioSource>();
        hullRenderer = GetComponent<MeshRenderer>();
        properties = new MaterialPropertyBlock();
        maxSpeed = Speed;
        msMultipliers = new System.Collections.Generic.List<float>();
        if (!tracksCenterForForceApply) tracksCenterForForceApply = transform.Find("Tracks");
        if (!tracksCenterForForceApply) tracksCenterForForceApply = transform;
    }

    bool Paused => GameHandler.instance && (GameHandler.instance.GameIsPaused || GameHandler.instance.GameIsOver);

    void Update()
    {
        // InputManager retains both arrow keys and WASD from TankiXDD.
        driveInput = Paused ? 0f : Input.GetAxisRaw("Vertical");
        turnInput = Paused ? 0f : Input.GetAxisRaw("Horizontal");
        if (engineAudio) engineAudio.pitch = Paused ? 0f : .2f + Mathf.Clamp01(Mathf.Abs(throttle.CurrentValue) + Mathf.Abs(steering.CurrentValue)) * .4f;
        if (hullRenderer && properties != null)
        {
            hullRenderer.GetPropertyBlock(properties);
            properties.SetFloat("_speed", -throttle.CurrentValue * multiplierForShader * maxSpeed - steering.CurrentValue * .01f * maxSpeed);
            hullRenderer.SetPropertyBlock(properties);
        }
        if (!Paused && Input.GetKeyDown(KeyCode.Delete))
        {
            rb.position += Vector3.up * 2f;
            rb.rotation = Quaternion.Euler(0f, transform.eulerAngles.y, 0f);
            rb.velocity = Vector3.zero;
            rb.angularVelocity = Vector3.zero;
        }
    }

    void FixedUpdate()
    {
        if (!rb) return;
        if (Paused) { driveInput = turnInput = 0f; throttle.Reset(0f); steering.Reset(0f); }
        throttle.SetTargetValue(driveInput);
        steering.SetTargetValue(turnInput);
        float drive = throttle.Update(Time.fixedDeltaTime), turn = steering.Update(Time.fixedDeltaTime);
        bool grounded = false;
        if (wheels != null) foreach (var wheel in wheels)
        {
            if (!wheel) continue;
            grounded |= wheel.isGrounded;
            bool powered = !Paused && Mathf.Abs(driveInput) > .01f;
            wheel.wheelDampingRate = powered ? 1f : 6f;
            wheel.motorTorque = powered ? .0001f : 0f;
            wheel.brakeTorque = powered ? 0f : 40f;
        }
        if (!grounded || Paused) return;
        rb.AddForceAtPosition(drive * Speed * transform.forward, tracksCenterForForceApply.position, ForceMode.Acceleration);
        rb.MoveRotation(rb.rotation * Quaternion.Euler(0f, turn * TurnSpeed * Time.fixedDeltaTime, 0f));
    }

    public override void RecalculateSpeed()
    {
        Speed = maxSpeed;
        if (msMultipliers != null) foreach (float multiplier in msMultipliers) Speed *= multiplier;
    }
    public override float GetMaxSpeed() => Speed;
    public override void SetMaxSpeed(float multiplier) => Speed *= multiplier;

    void OnDisable()
    {
        driveInput = turnInput = 0f;
        throttle.Reset(0f); steering.Reset(0f);
        if (wheels != null) foreach (var wheel in wheels)
        {
            if (!wheel) continue;
            wheel.motorTorque = 0f; wheel.brakeTorque = 40f;
        }
    }
}
