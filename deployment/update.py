"""Offline, pinned-channel desktop update staging for managed devices."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

IDENTITY = 'https://github.com/a45674567/openaudit/.github/workflows/stage-desktop.yml@refs/heads/main'
SUFFIX = {'mac':'macOS-arm64.zip','linux':'Linux-amd64.deb','windows':'Windows-x64-setup.exe'}

def version(s):
    if not re.fullmatch(r'(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}',s):
        raise ValueError('Use a release number such as 0.36.0')
    return tuple(map(int,s.split('.')))

def verify(path,root):
    subprocess.run(['cosign','verify-blob','--trusted-root',str(root),'--bundle',str(path)+'.sigstore.json',
        '--certificate-identity',IDENTITY,'--certificate-oidc-issuer',
        'https://token.actions.githubusercontent.com',str(path)],check=True,timeout=90)

def stage(channel,out,current,target,platform,root,rollback=False):
    if (version(target) >= version(current) if rollback else version(target) <= version(current)):
        raise ValueError('Wrong update direction or version already installed')
    root=root.resolve(strict=True)
    if not root.is_file() or root.is_relative_to(channel.resolve()) or root.is_relative_to(out.resolve()):
        raise ValueError('Keep trust material separate from packages and staging')
    name='OpenAudit-'+target+'-'+SUFFIX[platform]
    folder=channel/target
    dest=out/target
    out.mkdir(mode=0o700,parents=True,exist_ok=True)
    if dest.exists(): raise ValueError('Destination already staged')
    with tempfile.TemporaryDirectory(dir=out) as temp:
        work=Path(temp)
        for filename,limit in [('SHA256SUMS.txt',65536),(name,500_000_000)]:
            for suffix,cap in [('',limit),('.sigstore.json',2_000_000)]:
                source=folder/(filename+suffix)
                if source.is_symlink() or not source.is_file() or source.stat().st_size>cap:
                    raise ValueError('Missing or oversized release file')
                shutil.copyfile(source,work/source.name)
            verify(work/filename,root)
        sums=(work/'SHA256SUMS.txt').read_text('ascii').splitlines()
        digest=hashlib.sha256((work/name).read_bytes()).hexdigest()
        if [line for line in sums if line.endswith('  '+name)] != [digest+'  '+name]:
            raise ValueError('Checksum or package version mismatch')
        os.rename(work,dest)
    return dest/name

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--version',action='version',version='OpenAudit update 1')
    p.add_argument('channel',type=Path)
    p.add_argument('--current',required=True)
    p.add_argument('--trusted-root',type=Path,required=True,help='independently provisioned Sigstore trusted_root.json')
    p.add_argument('--platform',choices=SUFFIX,required=True)
    p.add_argument('-o','--output',type=Path,required=True)
    g=p.add_mutually_exclusive_group(required=True)
    g.add_argument('--target')
    g.add_argument('--latest',action='store_true')
    g.add_argument('--rollback',metavar='VERSION')
    a=p.parse_args()
    try:
        target=a.target or a.rollback
        version(a.current)
        if a.latest:
            versions=[f.name for f in a.channel.iterdir() if f.is_dir() and not f.is_symlink()
                      and re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+',f.name)]
            if not versions or version(max(versions,key=version))<=version(a.current):
                print('No newer package');return
            target=max(versions,key=version)
        print('Verified package staged for administrator installation',stage(
            a.channel,a.output,a.current,target,a.platform,a.trusted_root,bool(a.rollback)))
    except (OSError,ValueError,subprocess.SubprocessError) as e:
        p.exit(1,f'Staging failed. Installed version unchanged. {e}\n')
if __name__=='__main__': main()
