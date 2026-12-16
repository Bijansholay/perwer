# Perwer releases

The live site is https://perwerai.africa. The frontend stays on Vercel. Backend releases run in AWS account 372531240611 in us-east-1.

## Everyday changes

1. Branch from develop. Submit changes for review and merge to develop. Pull requests run a frontend build and Python tests that do not require the private model. Never commit credentials or Joblib files.
2. On pushes affecting backend, model metadata or CI, GitHub Actions runs the complete test suite with the verified model, builds and tests the image, pushes an immutable commit/run tag, and submits the digest to AWS. [GitHub Actions](https://github.com/Bijansholay/perwer/actions) links to each execution. A change confined to the frontend or documentation skips the backend release.
3. Check [development](https://us-east-1.console.aws.amazon.com/codesuite/codepipeline/pipelines/perwer-dev-release/view?region=us-east-1). Confirm Deploy succeeded and ECS perwer-dev reports a healthy task. This is a private integration environment without public ingress. Its local SQLite and Redis data are disposable. It has its own ECR repository, security group and execution role. It cannot access production database credentials. Use synthetic data only. Logs are in /ecs/perwer-dev.
4. Merge the reviewed commit to main. Vercel handles its frontend deployment separately and checks the author on private repositories. The two backend builds use different images because development includes local Redis. Check the exact production commit, Docker and dependency changes, model checksum and migration compatibility. A successful GitHub submission only means the release was submitted.
5. The authorized AWS reviewer opens [production](https://us-east-1.console.aws.amazon.com/codesuite/codepipeline/pipelines/perwer-prod-release/view?region=us-east-1), checks the execution digest against the GitHub summary and ECR tag, and approves or rejects Review. Reject unexpected or superseded releases. GitHub's publishing roles cannot approve, change the service or retrieve runtime secrets. Do not use Release change without a digest override.
6. The deployment Lambda runs Alembic once in a private Fargate task using the application role, then updates the ECS service. It does not run the account bootstrap. Check that Deploy succeeds, both production tasks are healthy, and https://perwerai.africa/health returns status ok with artifact_loaded true. Test login and a representative prediction. Check /ecs/perwer-prod and /aws/lambda/perwer-prod-deploy if needed.

## Update the model

An authorized model custodian runs the following from the repository root using the AWS CLI and a Python 3 workstation. Only stage trusted artifacts. Joblib can execute code. The script uploads a content-addressed, encrypted S3 version and writes the manifest. It does not deploy by itself.

    python docs/stage-model.py /path/to/mast_warning_model.joblib --profile YOUR_PROFILE

Review and commit backend/models/release.json to develop. Update model-specific fixtures and expected results in the same review if the model contract changes. Merge to main and follow the approval steps above. Do not remove previous model versions while releases rely on them.

## Recovery

ECS has a deployment circuit breaker. The controller checks the target revision and restores the prior task definition on a failed rollout or failed public health check. Migrations must be backward compatible. An image rollback cannot undo a database migration. Review backups and recovery options before approving any schema change.

If a release must be replayed, use the approved previous ECR digest from CodePipeline history for that environment. For production the AWS CLI command below creates a new review. Replace DIGEST_HEX with the 64 hex characters and use the authorized AWS profile. The historical production repository name is perwer-dev-backend. The isolated dev repository is perwer-sandbox.

    aws codepipeline start-pipeline-execution --region us-east-1 --name perwer-prod-release --source-revisions actionName=Image,revisionType=IMAGE_DIGEST,revisionValue=sha256:DIGEST_HEX

For development substitute perwer-dev-release. For a fresh build use Run workflow on develop or main. Do not overlap infrastructure applies with releases. If a build times out, verify the running ECS revision, deployment events and /perwer/ENV/release-image in Parameter Store before retrying. Reconcile the parameter with the healthy digest after a manual service rollback. Avoid deleting active images.

## Administration

Only trusted maintainers should be able to push to develop and main. Protect both branches and require review of workflow, migrations, model metadata and Docker changes. Keep production approval permission separate from GitHub write access. The AWS reviewer needs console read access to the pipeline and codepipeline:PutApprovalResult on perwer-prod-release/Review/ApproveProduction. No long-lived AWS keys belong in GitHub. GitHub OIDC is restricted to this repository's immutable ID, owner and exact branch. A transfer or rename requires reviewing the trust policy.

For handover, the Terraform operator maintains the Virginia release resources in infra/dev/delivery.tf, pipelines.tf, deploy-release.py, package-release.py and prod-tasks.tf in the infrastructure workspace. Run python package-release.py from infra/dev before planning. GitHub does not apply Terraform. Treat plans, state and passwords as confidential.
