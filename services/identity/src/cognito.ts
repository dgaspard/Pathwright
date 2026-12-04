import { ApiError, emailPk, type Config, type Store } from '@pathwright/shared';

/**
 * Passwordless email sign-in with Amazon Cognito (USER_AUTH flow + EMAIL_OTP challenge).
 * Requires a user pool on the Essentials/Plus feature plan with email OTP enabled as a first auth factor
 * (the CDK stack in infrastructure/ creates one). The Cognito user must exist for the email.
 *
 * NOTE: not exercised by the automated tests (they use AUTH_MODE=local). Verify against a real pool.
 */
export class CognitoMagicLink {
  constructor(
    private readonly config: Config,
    private readonly store: Store,
  ) {}

  private async client() {
    const mod = await import('@aws-sdk/client-cognito-identity-provider');
    return { mod, client: new mod.CognitoIdentityProviderClient({ region: this.config.region }) };
  }

  private requireConfig(): string {
    if (!this.config.cognito.clientId) {
      throw new ApiError('INTERNAL_ERROR', 'COGNITO_CLIENT_ID must be set when AUTH_MODE=cognito');
    }
    return this.config.cognito.clientId;
  }

  async start(email: string): Promise<void> {
    const clientId = this.requireConfig();
    const { mod, client } = await this.client();
    try {
      const res = await client.send(
        new mod.InitiateAuthCommand({
          ClientId: clientId,
          AuthFlow: 'USER_AUTH',
          AuthParameters: { USERNAME: email, PREFERRED_CHALLENGE: 'EMAIL_OTP' },
        }),
      );
      if (res.Session) {
        // Cognito issues one Session per sign-in attempt; keep it server-side until the code comes back.
        await this.store.put({ pk: `COGNITO#${email}`, sk: 'SESSION', session: res.Session, expiresAt: Date.now() + 3 * 60_000 });
      }
    } catch {
      // Do not reveal whether the account exists.
    }
  }

  /** Returns the Cognito ID token. */
  async finish(email: string, code: string): Promise<string> {
    const clientId = this.requireConfig();
    const rec = await this.store.get<{ pk: string; sk: string; session: string; expiresAt: number }>(`COGNITO#${email}`, 'SESSION');
    if (!rec || rec.expiresAt < Date.now()) throw new ApiError('UNAUTHENTICATED', 'Invalid or expired code');
    const { mod, client } = await this.client();
    try {
      const res = await client.send(
        new mod.RespondToAuthChallengeCommand({
          ClientId: clientId,
          ChallengeName: 'EMAIL_OTP',
          Session: rec.session,
          ChallengeResponses: { USERNAME: email, EMAIL_OTP_CODE: code },
        }),
      );
      await this.store.delete(`COGNITO#${email}`, 'SESSION');
      const token = res.AuthenticationResult?.IdToken;
      if (!token) throw new Error('no token');
      // The account must also exist in Pathwright (provisioned tenant membership).
      if (!(await this.store.get(emailPk(email), 'USER'))) throw new ApiError('UNAUTHENTICATED', 'No Pathwright account for this email');
      return token;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError('UNAUTHENTICATED', 'Invalid or expired code');
    }
  }
}
