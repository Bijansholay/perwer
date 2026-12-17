# Perwer releases

The live site is https://perwerai.africa. The frontend stays on Vercel. Backend releases run in AWS account 372531240611 in us-east-1.

## Everyday changes

1. Branch from develop. Submit changes for review and merge to develop. Pull requests run a frontend build and Python tests that do not require the private model. Never commit credentials or Joblib files.
2. Push to develop for Python unit tests and the frontend build. No AWS credentials, image publication or deployment are needed on develop.
3. Review the code, workflow, model checksum and migration compatibility before merging to main. Main automatically releases backend, model manifest or CI changes after checks pass. Frontend-only changes and documentation skip the AWS release. Vercel handles the frontend separately and checks commit author access.
4. Follow [GitHub Actions](https://github.com/Bijansholay/perwer/actions). The release job verifies the private model, runs the full suite, builds and smoke-tests the container, pushes the image to ECR and starts [production](https://us-east-1.console.aws.amazon.com/codesuite/codepipeline/pipelines/perwer-prod-release/view?region=us-east-1) with its exact digest. No AWS approval is required. The job waits for the rollout result. Cancelling GitHub Actions after submission does not stop AWS.
5. The deployment Lambda runs Alembic once in a private Fargate task using the application role, then updates the ECS service. It does not run the account bootstrap. Check that Deploy succeeds, both production tasks are healthy, and https://perwerai.africa/health returns status ok with artifact_loaded true. Test login and a representative prediction. Check /ecs/perwer-prod and /aws/lambda/perwer-prod-deploy if needed.

## Update the model

An authorized model custodian runs the following from the repository root using the AWS CLI and a Python 3 workstation. Only stage trusted artifacts. Joblib can execute code. The script uploads a content-addressed, encrypted S3 version and writes the manifest. It does not deploy by itself.

    python docs/stage-model.py /path/to/mast_warning_model.joblib --profile YOUR_PROFILE

Review and commit backend/models/release.json to develop. Update model-specific fixtures and expected results in the same review if the model contract changes. Merge to main and monitor the automatic deployment. Do not remove previous model versions while releases rely on them.

## Recovery

ECS has a deployment circuit breaker. The controller checks the target revision and restores the prior task definition on a failed rollout or failed public health check. Migrations must be backward compatible. An image rollback cannot undo a database migration. Review backups and recovery options before approving any schema change.

If a release must be replayed, use the approved previous ECR digest from CodePipeline history for that environment. For production the AWS CLI command below immediately starts a deployment. Replace DIGEST_HEX with the 64 hex characters and use the authorized AWS profile. The historical production repository name is perwer-dev-backend.

    aws codepipeline start-pipeline-execution --region us-east-1 --name perwer-prod-release --source-revisions actionName=Image,revisionType=IMAGE_DIGEST,revisionValue=sha256:DIGEST_HEX

For a fresh production deployment use Run workflow on main. Do not overlap infrastructure applies with releases. If a build times out, verify the running ECS revision, deployment events and /perwer/ENV/release-image in Parameter Store before retrying. Reconcile the parameter with the healthy digest after a manual service rollback. Avoid deleting active images.

## Administration

Only trusted maintainers should be able to push to develop and main. Protect both branches and require review of workflow, migrations, model metadata and Docker changes. Anyone who can change main can ship production code. Only main can assume the AWS publishing role. No long-lived AWS keys belong in GitHub. Review OIDC trust before repository transfers or renames.

For handover, the Terraform operator maintains the Virginia release resources in infra/dev/delivery.tf, pipelines.tf, deploy-release.py, package-release.py and prod-tasks.tf in the infrastructure workspace. Run python package-release.py from infra/dev before planning. GitHub does not apply Terraform. Treat plans, state and passwords as confidential.
