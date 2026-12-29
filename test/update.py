from pathlib import Path
import sys, tempfile, hashlib
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from deployment import update

with tempfile.TemporaryDirectory() as temp:
    root=Path(temp)
    channel=root/'channel'
    folder=channel/'0.36.0'
    folder.mkdir(parents=True)
    target='OpenAudit-0.36.0-Linux-amd64.deb'
    data=b'fixture'
    (folder/target).write_bytes(data)
    (folder/'SHA256SUMS.txt').write_text(hashlib.sha256(data).hexdigest()+'  '+target+'\n')
    for f in list(folder.iterdir()):
        (folder/(f.name+'.sigstore.json')).write_bytes(b'fixture')
    trust=root/"trust.json"
    trust.write_text("{}")
    args=channel,root/'stage','0.33.0','0.36.0','linux',trust
    with patch.object(update.subprocess,'run') as call:
        try: update.stage(*args[:-1],folder/'SHA256SUMS.txt')
        except ValueError: pass
        else: raise AssertionError('Package-controlled root accepted')
        call.side_effect=update.subprocess.CalledProcessError(1,'cosign')
        try: update.stage(*args)
        except update.subprocess.CalledProcessError: pass
        else: raise AssertionError()
        call.side_effect=None
        (folder/target).write_bytes(data+b'!')
        try: update.stage(*args)
        except ValueError: pass
        else: raise AssertionError()
        assert not (root/'stage'/'0.36.0').exists()
        (folder/target).write_bytes(data)
        assert update.stage(*args).read_bytes()==data
        assert call.call_count==5 and all(update.IDENTITY in c.args[0] and '--trusted-root' in c.args[0] and str(trust.resolve()) in c.args[0] for c in call.call_args_list)
        try: update.stage(channel,root/'other','0.37.0','0.36.0','linux',trust)
        except ValueError: pass
        else: raise AssertionError()
        assert update.stage(channel,root/'other','0.37.0','0.36.0','linux',trust,True).is_file()
print('Update staging, verification failures and explicit rollback passed')
