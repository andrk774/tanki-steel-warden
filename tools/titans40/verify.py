"""Read-only audit of the published version 40 Android test build.

Requires Python 3.11+, aapt, apksigner and zipalign from Android build-tools 36.
Checks this release's certificate. Independently verify the expected SHA-256.
"""
import sys,re,hashlib,struct,subprocess,json,zipfile,stat
from pathlib import Path
cert="355ce55645605cd1302d7dedce3a6207bf1cb30f51f3115fabc6c7190a3f3813"
def require(cond,reason):
    if not cond: raise SystemExit("APK verification failed. "+reason)
def cmd(*args):
    return subprocess.check_output(args,text=True)
def signer(apk):
    output=cmd('apksigner','verify','--verbose','--print-certs',apk)
    digests=re.findall(r'^Signer #\d+ certificate SHA-256 digest: (\w+)$',output,re.M)
    require(digests==[cert],"Unexpected certificate or signer count")
    versions=re.findall(r'^Verified using (v[0-9.]+) scheme .*: true$',output,re.M)
    require('v2' in versions,"Android 7 requires v2 when v1 is omitted")
    return versions
def check(apk):
    data=cmd('aapt','dump','badging',apk)
    xml=cmd('aapt','dump','xmltree',apk,'AndroidManifest.xml')
    require("package: name='com.steelwarden.titans' versionCode='40000' versionName='40.0.0'" in data,"Unexpected version or application ID")
    require("sdkVersion:'24'" in data and "targetSdkVersion:'33'" in data,"SDK mismatch")
    require("launchable-activity: name='com.unity3d.player.UnityPlayerActivity'" in data,"Missing launch activity")
    require("application-debuggable" not in data and 'application-testOnly' not in data,"Test-only or debuggable APK")
    require("android.intent.category.LAUNCHER" in xml and "android.intent.action.MAIN" in xml,"Missing launcher")
    activities=re.split('E: activity(?: |$)',xml)
    main=[a.split('E: intent-filter')[0] for a in activities[1:] if 'com.unity3d.player.UnityPlayerActivity' in a.split('E: intent-filter')[0]]
    require(len(main)==1 and re.search(r'android:exported[^\n]*=\(type 0x12\)0x(?:ffffffff|1)\b',main[0]),"Unity activity is missing android:exported=true")
    perms=sorted(set(re.findall(r"^uses-permission(?:-sdk-\d+)?: name='([^']+)'",data,re.M)))
    gl=re.search(r"uses-gl-es: '([^']+)'",data)
    with zipfile.ZipFile(apk) as z:
        files=z.namelist()
        require(len(set(files))==len(files),"Duplicate paths")
        for f in z.infolist():
            p=Path(f.filename)
            require(not p.is_absolute() and '..' not in p.parts and not stat.S_ISLNK(f.external_attr>>16) and not f.flag_bits&1,"Suspicious entry "+str(p))
            require(p.suffix.lower() not in {'.jks','.keystore','.p12','.pem','.key','.apk','.aab','.cs','.cpp','.pdb','.csproj'} and not set(p.parts)&{'.git','.env'},"Unexpected file "+str(p))
        require(z.testzip() is None,"ZIP CRC failed")
        for path in ('AndroidManifest.xml','classes.dex','resources.arsc','assets/bin/Data/boot.config','assets/bin/Data/Managed/Metadata/global-metadata.dat'):
            require(path in files and z.getinfo(path).file_size>0,'Missing '+path)
        libs=[p for p in files if p.startswith('lib/') and p.endswith('.so')]
        require(set(p.split('/')[1] for p in libs)=={'arm64-v8a'},"Unexpected ABI")
        require({'libunity.so','libil2cpp.so','libmain.so'}.issubset(set(Path(p).name for p in libs)),"Missing native runtime")
        aligns={}
        for p in libs:
            buf=z.read(p)
            require(buf[:6]==b'\x7fELF\x02\x01' and struct.unpack_from('<H',buf,18)[0]==183,'Expected ELF64 AArch64 in '+p)
            off=struct.unpack_from('<Q',buf,32)[0]
            stride,n=struct.unpack_from('<HH',buf,54)
            loads=[struct.unpack_from('<Q',buf,i+48)[0] for i in range(off,off+stride*n,stride) if struct.unpack_from('<I',buf,i)[0]==1]
            require(loads and min(loads)>=4096,'Invalid ELF alignment for '+p)
            aligns[Path(p).name]=min(loads)
        require(any(f.startswith('assets/bin/Data/') and (f.endswith(('.unity3d','level0','globalgamemanagers')) or 'data.unity3d' in f) for f in files),'No Unity level data')
    return dict(package='com.steelwarden.titans',versionName='40.0.0',versionCode=40000,minSdk=24,targetSdk=33,debuggable=False,unityActivityExported=True,permissions=perms,gles=gl[1] if gl else None,nativeArm64ElfAlignment=aligns,zipCRC=True,entries=len(files))

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 verify.py path/to/Steel-Warden-40.0.0-arm64.apk")
    path = Path(sys.argv[1]).resolve(strict=True)
    data = check(path)
    require(not data["permissions"], "Unexpected Android permissions in offline mode")
    cmd("zipalign", "-c", "-P", "16", "4", path)
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    data.update(verifiedSignatures=signer(path), signerSha256=cert, certificate="Android Debug",
                zipAligned=True, bytes=path.stat().st_size, sha256=digest)
    print(json.dumps(data, indent=2, ensure_ascii=False))
