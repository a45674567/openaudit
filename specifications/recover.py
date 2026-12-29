"""Restore damaged stored members from a second copy, requiring a trusted package digest."""
import argparse, os, sys, struct, tempfile
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, BadZipFile
from portable import read, LIMIT

def recover(damaged, donor, expected, destination):
    if any(f.stat().st_size>LIMIT for f in [damaged,donor]):
        raise ValueError('Package exceeds recovery limit')
    raw=bytearray(damaged.read_bytes())
    if sha256(raw).hexdigest()==expected:
        raise ValueError('Original file already matches inventory')
    fixed=[]
    with ZipFile(damaged) as source, ZipFile(donor) as spare:
        for archive in (source,spare):
            members=archive.infolist()
            if (len(set(archive.namelist()))!=len(members) or sum(m.file_size for m in members)>LIMIT
                or any(m.compress_type or m.compress_size!=m.file_size or m.flag_bits & 1 for m in members)):
                raise ValueError('Unsupported or ambiguous package')
        for entry in source.infolist():
            if entry.is_dir(): continue
            try:source.read(entry)
            except BadZipFile:
                replacement=spare.read(entry.filename)
                if len(replacement)!=entry.file_size:raise ValueError('Different donor member length')
                offset=entry.header_offset
                name,extra=struct.unpack_from('<HH',raw,offset+26)
                start=offset+30+name+extra
                if start+len(replacement)>len(raw):raise ValueError('Invalid entry range')
                raw[start:start+len(replacement)]=replacement
                fixed.append(entry.filename)
    if not fixed or sha256(raw).hexdigest()!=expected:
        raise ValueError('No exact reconstruction. Use a verified backup.')
    with tempfile.TemporaryDirectory(dir=destination.parent) as work:
        path=Path(work)/'trial.audit'
        with path.open('xb') as f:
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
        read(path)
        os.link(path,destination)
    return fixed

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('damaged',type=Path)
    parser.add_argument('donor',type=Path)
    parser.add_argument('--sha256',required=True,help='trusted digest recorded before the damage')
    parser.add_argument('-o','--output',type=Path,required=True)
    parser.add_argument('--version',action='version',version='OpenAudit recovery 1')
    args=parser.parse_args()
    try:
        print('Recovered members',len(recover(args.damaged,args.donor,args.sha256,args.output)))
    except (OSError,ValueError,BadZipFile,KeyError,struct.error):
        sys.exit('Could not restore exact original. Check the donor, inventory and destination.')
