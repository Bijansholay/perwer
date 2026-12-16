#!/usr/bin/env bash
set -euo pipefail
case "$GITHUB_REF" in
  refs/heads/develop) stage=dev; repo=perwer-sandbox ;;
  refs/heads/main) stage=prod; repo=perwer-dev-backend ;;
  *) exit 1 ;;
esac
account=372531240611
export AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1
registry="$account.dkr.ecr.$AWS_REGION.amazonaws.com"
export AWS_ROLE_ARN="arn:aws:iam::$account:role/perwer-$stage-github-publish"
export AWS_ROLE_SESSION_NAME="release-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
export AWS_WEB_IDENTITY_TOKEN_FILE="$RUNNER_TEMP/oidc-token"
trap 'rm -f "$AWS_WEB_IDENTITY_TOKEN_FILE"; docker logout "$registry" >/dev/null 2>&1 || true' EXIT
umask 077
refresh_identity() {
  curl -fsS -H "Authorization: Bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=sts.amazonaws.com" | jq -er .value > "$AWS_WEB_IDENTITY_TOKEN_FILE"
}
refresh_identity
[[ "$(aws sts get-caller-identity --query Account --output text)" == "$account" ]]
sha=$(jq -er .sha256 models/release.json)
version=$(jq -er .version models/release.json)
[[ "$sha" =~ ^[a-f0-9]{64}$ ]]
file=mast_warning_model.joblib
aws s3api get-object --bucket "perwer-dev-models-$account-$AWS_REGION" --key "models/$sha/$file" --version-id "$version" "models/$file" >/dev/null
echo "$sha  models/$file" | sha256sum -c -
curl -fsS "https://truststore.pki.rds.amazonaws.com/us-east-1/us-east-1-bundle.pem" -o rds-ca.pem
python -m pip install -r requirements-dev.txt -r requirements-catboost.txt
python -m pytest -q
tag="$GITHUB_SHA-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
image="$registry/$repo:$tag"
docker build --provenance=false --build-arg STAGE="$stage" --label "org.opencontainers.image.revision=$GITHUB_SHA" -f Dockerfile.aws -t "$image" .
docker run --rm --network none "$image" python -c "from app.engine import load_artifact,health_info; load_artifact(); assert health_info()['artifact_loaded'] and not health_info()['version_warnings']"
refresh_identity
aws ecr get-login-password | docker login --username AWS --password-stdin "$registry"
docker push "$image"
digest=$(aws ecr describe-images --repository-name "$repo" --image-ids imageTag="$tag" --query 'imageDetails[0].imageDigest' --output text)
[[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]
pipeline="perwer-$stage-release"
id=$(aws codepipeline start-pipeline-execution --name "$pipeline" --source-revisions "actionName=Image,revisionType=IMAGE_DIGEST,revisionValue=$digest" --query pipelineExecutionId --output text)
echo "### $stage candidate $tag - $digest" >> "$GITHUB_STEP_SUMMARY"
echo "[AWS release $id](https://us-east-1.console.aws.amazon.com/codesuite/codepipeline/pipelines/$pipeline/executions/$id/timeline?region=us-east-1)" >> "$GITHUB_STEP_SUMMARY"
echo "Submitted $id"
if [[ "$stage" == prod ]]; then
  echo "Requires separate approval in AWS CodePipeline." >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi
for i in {1..70}; do
  if (( i % 10 == 0 )); then refresh_identity; fi
  status=$(aws codepipeline get-pipeline-execution --pipeline-name "$pipeline" --pipeline-execution-id "$id" --query pipelineExecution.status --output text)
  case "$status" in Succeeded) exit 0;; InProgress) sleep 12;; *) echo "$status"; exit 1;; esac
done
exit 1
