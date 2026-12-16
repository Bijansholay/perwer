"""Stage an approved Joblib artifact from a trusted administrator workstation."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

bucket = 'perwer-dev-models-372531240611-us-east-1'
parser = argparse.ArgumentParser()
parser.add_argument('file', type=Path)
parser.add_argument('--profile', required=True)
args = parser.parse_args()


def aws(*cmd):
    return json.loads(subprocess.check_output(
        ['aws', '--profile', args.profile, '--region', 'us-east-1', '--no-cli-pager',
         '--output', 'json', *cmd]))


if aws('sts', 'get-caller-identity')['Account'] != '372531240611':
    raise SystemExit("Unexpected AWS account")
with tempfile.TemporaryDirectory() as directory:
    copy = Path(directory) / 'mast_warning_model.joblib'
    data = args.file.read_bytes()
    if not data:
        raise SystemExit("Empty file")
    copy.write_bytes(data)
    digest = hashlib.sha256(data).hexdigest()
    key = f'models/{digest}/{copy.name}'
    config = aws('s3api', 'get-bucket-encryption', '--bucket', bucket)
    kms = config['ServerSideEncryptionConfiguration']['Rules'][0]['ApplyServerSideEncryptionByDefault']['KMSMasterKeyID']
    result = aws('s3api', 'put-object', '--bucket', bucket, '--key', key,
                 '--server-side-encryption', 'aws:kms', '--ssekms-key-id', kms,
                 '--checksum-algorithm', 'SHA256', '--body', str(copy))
    if result.get('ServerSideEncryption') != 'aws:kms' or not result.get('VersionId'):
        raise SystemExit('Missing encryption or version')
    manifest = Path(__file__).resolve().parents[1] / 'backend/models/release.json'
    manifest.write_text(json.dumps({'sha256': digest, 'version': result['VersionId']},
                                   indent=2) + '\n', encoding='utf-8')
    print('Review and commit only the manifest:', manifest)
