import * as path from 'node:path';
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import type { Construct } from 'constructs';

export interface PathwrightStackProps extends StackProps {
  stage: string;
}

/**
 * Minimal, cost-conscious core resources for dev parity. Intentionally NOT included (see
 * base-project-decisions.md): EventBridge rules/targets, deployment pipelines, multi-region/HA/DR, custom domains, WAF.
 *
 * NOTE: authored without a synth run in the generation sandbox. Run `npm run synth -w @pathwright/infrastructure`
 * and adjust to your aws-cdk-lib version if needed (the Cognito passwordless options are recent).
 */
export class PathwrightStack extends Stack {
  constructor(scope: Construct, id: string, props: PathwrightStackProps) {
    super(scope, id, props);
    const prefix = `pathwright-${props.stage}`;

    // Single-table design, on-demand billing, encrypted at rest (AWS-owned key by default).
    const table = new dynamodb.Table(this, 'MainTable', {
      tableName: `${prefix}-main`,
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY, // exploration app: tear-down friendly
    });

    // Passwordless email sign-in (magic code) via Cognito USER_AUTH + EMAIL_OTP.
    const userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `${prefix}-users`,
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      featurePlan: cognito.FeaturePlan.ESSENTIALS,
      // Cognito requires password to stay enabled as a first factor; we only use the EMAIL_OTP flow.
      signInPolicy: { allowedFirstAuthFactors: { emailOtp: true, password: true } },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const userPoolClient = userPool.addClient('WebClient', {
      userPoolClientName: `${prefix}-web`,
      generateSecret: false,
      authFlows: { user: true },
      disableOAuth: true, // app uses the USER_AUTH API flow, not the hosted UI
    });

    // One Lambda serves every service (the gateway composition root). Split later if ever needed.
    const api = new NodejsFunction(this, 'ApiFunction', {
      functionName: `${prefix}-api`,
      entry: path.join(__dirname, '../../services/gateway/src/lambda.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      memorySize: 512,
      timeout: Duration.seconds(30),
      bundling: { minify: true, sourceMap: false },
      environment: {
        NODE_ENV: 'production',
        DYNAMODB_TABLE_PREFIX: prefix,
        STORE: 'dynamodb',
        AUTH_MODE: 'cognito',
        COGNITO_USER_POOL_ID: userPool.userPoolId,
        COGNITO_CLIENT_ID: userPoolClient.userPoolClientId,
        // Placeholder AI by default. To use Grok, store GROK_API_KEY in Secrets Manager / SSM and read it at startup.
        AI_PROVIDER: 'placeholder',
        INTERNAL_API_TOKEN: `${prefix}-internal-change-me`,
      },
    });
    table.grantReadWriteData(api);
    userPool.grant(api, 'cognito-idp:InitiateAuth', 'cognito-idp:RespondToAuthChallenge');

    const httpApi = new apigw.HttpApi(this, 'HttpApi', {
      apiName: `${prefix}-api`,
      defaultIntegration: new HttpLambdaIntegration('ApiIntegration', api),
    });

    new CfnOutput(this, 'ApiUrl', { value: httpApi.apiEndpoint });
    new CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: userPoolClient.userPoolClientId });
    new CfnOutput(this, 'TableName', { value: table.tableName });
  }
}
