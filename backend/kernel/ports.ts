export type Runtime = {
  now(): number;
  newId(): string;
  otpCode(): string;
  readonly demoEnabled: boolean;
  readonly deletionDeliveryReady: boolean;
  readonly mailReady: boolean;
  security: {
    hmac(value: string): string;
    hash(value: string): string;
    token(): string;
    equal(a: string, b: string): boolean;
  };
};
export type Transaction<DB> = <T>(
  work: (db: DB) => Promise<T>,
  write?: boolean,
) => Promise<T>;
