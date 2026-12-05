export interface FederatedIdentity {
  provider: "ciudadania-digital" | "mock";
  issuer: string;
  subject: string;
  simulated: boolean;
  email?: string;
  givenName?: string;
  familyName?: string;
  displayName: string;
  documentHash?: string;
}

export interface DiscoveryDocument {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  jwks_uri?: string;
  end_session_endpoint?: string;
}
