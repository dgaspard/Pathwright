import { App } from 'aws-cdk-lib';
import { PathwrightStack } from '../lib/pathwright-stack';

const app = new App();
const stage = app.node.tryGetContext('stage') ?? 'dev';

new PathwrightStack(app, `Pathwright-${stage}`, {
  stage,
  env: { region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1', account: process.env.CDK_DEFAULT_ACCOUNT },
});
